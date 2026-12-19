"use client";

import { db } from "./db";
import type { ChatMessageRecord, UserProfile, WatchlistItem } from "@/types/user";

/**
 * Google Drive (appDataFolder) 同期でやり取りするスナップショット形式。
 * `stocks` は public/data/stocks.json 由来の読み取り専用キャッシュのため同期対象外。
 */
export interface SyncSnapshot {
  schemaVersion: 1;
  exportedAt: number;
  profile: UserProfile | null;
  chats: ChatMessageRecord[];
  watchlist: WatchlistItem[];
}

export interface SyncStatus {
  provider: "local" | "google-drive";
  connected: boolean;
  lastSyncedAt: number | null;
  message?: string;
}

export interface SyncPullResult {
  snapshot: SyncSnapshot | null;
  pulledAt: number;
}

export interface SyncPushResult {
  pushedAt: number;
  remoteRevision?: string;
}

/**
 * クラウド同期アダプタの共通インターフェース。
 * 次セッションで GoogleDriveSyncAdapter を実装し、この型に適合させる。
 */
export interface SyncAdapter {
  readonly provider: SyncStatus["provider"];
  getStatus(): Promise<SyncStatus>;
  pull(): Promise<SyncPullResult>;
  push(snapshot: SyncSnapshot): Promise<SyncPushResult>;
}

export const LAST_SYNC_KEY = "meigara-navi-ai:last-sync-at";

export interface MergeStats {
  mergedProfiles: number;
  mergedChats: number;
  mergedWatchlist: number;
}

export function getLastSyncedAt(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_SYNC_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function setLastSyncedAt(timestamp: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_SYNC_KEY, String(timestamp));
  } catch {
    // localStorage が無効な環境では無視
  }
}

/**
 * ローカルとリモートのスナップショットを各レコードの `updatedAt` ベース
 * （Last-Write-Wins）でマージした純粋なスナップショットと更新件数を返す。
 */
export function mergeSnapshots(
  local: SyncSnapshot,
  remote: SyncSnapshot
): { merged: SyncSnapshot; stats: MergeStats } {
  let mergedProfiles = 0;
  let profile: UserProfile | null = local.profile;

  if (remote.profile) {
    if (!local.profile || remote.profile.updatedAt > local.profile.updatedAt) {
      profile = remote.profile;
      mergedProfiles = 1;
    }
  }

  const chatMap = new Map<string, ChatMessageRecord>();
  for (const localChat of local.chats) {
    chatMap.set(localChat.id, localChat);
  }
  let mergedChats = 0;
  for (const remoteChat of remote.chats) {
    const existing = chatMap.get(remoteChat.id);
    if (!existing || remoteChat.updatedAt > existing.updatedAt) {
      chatMap.set(remoteChat.id, remoteChat);
      mergedChats += 1;
    }
  }
  const chats = Array.from(chatMap.values()).sort(
    (a, b) => a.createdAt - b.createdAt
  );

  const watchlistMap = new Map<string, WatchlistItem>();
  for (const localItem of local.watchlist) {
    watchlistMap.set(localItem.id, localItem);
  }
  let mergedWatchlist = 0;
  for (const remoteItem of remote.watchlist) {
    const existing = watchlistMap.get(remoteItem.id);
    if (!existing || remoteItem.updatedAt > existing.updatedAt) {
      watchlistMap.set(remoteItem.id, remoteItem);
      mergedWatchlist += 1;
    }
  }
  const watchlist = Array.from(watchlistMap.values()).sort(
    (a, b) => a.createdAt - b.createdAt
  );

  return {
    merged: {
      schemaVersion: 1,
      exportedAt: Date.now(),
      profile,
      chats,
      watchlist,
    },
    stats: {
      mergedProfiles,
      mergedChats,
      mergedWatchlist,
    },
  };
}

/**
 * ローカルの IndexedDB から同期対象テーブルをスナップショットとして書き出す。
 */
export async function exportLocalSnapshot(): Promise<SyncSnapshot> {
  const [profiles, chats, watchlist] = await Promise.all([
    db.profile.toArray(),
    db.chats.orderBy("createdAt").toArray(),
    db.watchlist.orderBy("createdAt").toArray(),
  ]);

  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    profile: profiles[0] ?? null,
    chats,
    watchlist,
  };
}

/**
 * リモートから取得したスナップショットを `updatedAt` ベースの
 * Last-Write-Wins (LWW) 戦略でローカル IndexedDB にマージする。
 */
export async function importLocalSnapshot(
  remote: SyncSnapshot
): Promise<MergeStats> {
  let mergedProfiles = 0;
  let mergedChats = 0;
  let mergedWatchlist = 0;

  await db.transaction("rw", [db.profile, db.chats, db.watchlist], async () => {
    if (remote.profile) {
      const local = await db.profile.get(remote.profile.id);
      if (!local || remote.profile.updatedAt > local.updatedAt) {
        await db.profile.put(remote.profile);
        mergedProfiles = 1;
      }
    }

    for (const remoteChat of remote.chats) {
      const local = await db.chats.get(remoteChat.id);
      if (!local || remoteChat.updatedAt > local.updatedAt) {
        await db.chats.put(remoteChat);
        mergedChats += 1;
      }
    }

    for (const remoteItem of remote.watchlist) {
      const local = await db.watchlist.get(remoteItem.id);
      if (!local || remoteItem.updatedAt > local.updatedAt) {
        await db.watchlist.put(remoteItem);
        mergedWatchlist += 1;
      }
    }
  });

  setLastSyncedAt(Date.now());

  return { mergedProfiles, mergedChats, mergedWatchlist };
}

/**
 * MVP用のローカルスタブアダプタ（外部通信は行わない）。
 * 次セッションで Google Drive appDataFolder 同期を実装する際に差し替える。
 */
export const localSyncAdapter: SyncAdapter = {
  provider: "local",
  async getStatus() {
    return {
      provider: "local",
      connected: false,
      lastSyncedAt: getLastSyncedAt(),
      message: "ブラウザ内保存（Google Drive同期は未接続）",
    };
  },
  async pull() {
    return {
      snapshot: null,
      pulledAt: Date.now(),
    };
  },
  async push() {
    const now = Date.now();
    setLastSyncedAt(now);
    return { pushedAt: now };
  },
};
