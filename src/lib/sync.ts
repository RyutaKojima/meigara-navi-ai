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

const LAST_SYNC_KEY = "meigara-navi-ai:last-sync-at";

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
): Promise<{ mergedProfiles: number; mergedChats: number; mergedWatchlist: number }> {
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

  if (typeof window !== "undefined") {
    window.localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
  }

  return { mergedProfiles, mergedChats, mergedWatchlist };
}

/**
 * MVP用のローカルスタブアダプタ（外部通信は行わない）。
 * 次セッションで Google Drive appDataFolder 同期を実装する際に差し替える。
 */
export const localSyncAdapter: SyncAdapter = {
  provider: "local",
  async getStatus() {
    const raw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LAST_SYNC_KEY)
        : null;
    return {
      provider: "local",
      connected: false,
      lastSyncedAt: raw ? Number(raw) : null,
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
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LAST_SYNC_KEY, String(now));
    }
    return { pushedAt: now };
  },
};
