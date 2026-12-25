"use client";

import Dexie, { type EntityTable } from "dexie";
import type { Stock } from "@/types/stock";
import {
  DEFAULT_PROFILE_ID,
  DEFAULT_SESSION_ID,
  type ChatMessageRecord,
  type UserProfile,
  type WatchlistItem,
} from "@/types/user";

export const DB_NAME = "meigara-navi-ai";
export const STOCKS_CACHE_VERSION = "2026-12-19-v1";
export const STOCKS_VERSION_STORAGE_KEY = "meigara-navi-ai:stocks-version";
export const STOCKS_UPDATED_AT_STORAGE_KEY = "meigara-navi-ai:stocks-cached-at";

export class MeigaraNaviDB extends Dexie {
  stocks!: EntityTable<Stock, "id">;
  profile!: EntityTable<UserProfile, "id">;
  chats!: EntityTable<ChatMessageRecord, "id">;
  watchlist!: EntityTable<WatchlistItem, "id">;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      stocks:
        "&id, code, sector, market, dividendYield, per, pbr, roe, equityRatio, updatedAt",
      profile: "&id, updatedAt",
      chats: "&id, sessionId, role, createdAt, updatedAt",
      watchlist: "&id, stockCode, createdAt, updatedAt",
    });
  }
}

export const db = new MeigaraNaviDB();

export function createDefaultProfile(): UserProfile {
  return {
    id: DEFAULT_PROFILE_ID,
    riskTolerance: "medium",
    investmentHorizon: "long",
    priorities: ["財務健全性（潰れにくさ）", "高配当・インカム"],
    budgetNote: "",
    freeNote: "",
    updatedAt: 0,
  };
}

/**
 * 初回アクセス時、またはデータバージョン更新時に
 * public/data/stocks.json を取得して IndexedDB へキャッシュする。
 */
export async function ensureStocksLoaded(forceReload = false): Promise<{
  count: number;
  fromCache: boolean;
  cachedAt: number | null;
}> {
  if (typeof window === "undefined") {
    return { count: 0, fromCache: false, cachedAt: null };
  }

  const storedVersion = window.localStorage.getItem(STOCKS_VERSION_STORAGE_KEY);
  const storedCachedAt = window.localStorage.getItem(
    STOCKS_UPDATED_AT_STORAGE_KEY
  );
  const currentCount = await db.stocks.count();

  if (
    !forceReload &&
    storedVersion === STOCKS_CACHE_VERSION &&
    currentCount > 0
  ) {
    return {
      count: currentCount,
      fromCache: true,
      cachedAt: storedCachedAt ? Number(storedCachedAt) : null,
    };
  }

  const response = await fetch("/data/stocks.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`銘柄データの取得に失敗しました (${response.status})`);
  }

  const stocks = (await response.json()) as Stock[];
  const now = Date.now();

  await db.transaction("rw", db.stocks, async () => {
    await db.stocks.clear();
    await db.stocks.bulkPut(stocks);
  });

  window.localStorage.setItem(STOCKS_VERSION_STORAGE_KEY, STOCKS_CACHE_VERSION);
  window.localStorage.setItem(STOCKS_UPDATED_AT_STORAGE_KEY, String(now));

  return { count: stocks.length, fromCache: false, cachedAt: now };
}

export async function getAllCachedStocks(): Promise<Stock[]> {
  return db.stocks.toArray();
}

export async function getOrCreateProfile(): Promise<UserProfile> {
  const existing = await db.profile.get(DEFAULT_PROFILE_ID);
  if (existing) {
    return existing;
  }
  const initial = createDefaultProfile();
  // 未編集の初期プロフィールであることを示すため updatedAt: 0 のまま保存する。
  // 別端末で Google Drive から復元する際、updatedAt ベースの LWW マージで
  // 保存済みリモートプロフィールに正しく置き換えられるようにするため。
  await db.profile.put(initial);
  return initial;
}

export async function saveProfile(
  updates: Omit<UserProfile, "id" | "updatedAt">
): Promise<UserProfile> {
  const next: UserProfile = {
    id: DEFAULT_PROFILE_ID,
    ...updates,
    updatedAt: Date.now(),
  };
  await db.profile.put(next);
  return next;
}

export async function addChatMessage(
  message: Omit<ChatMessageRecord, "id" | "sessionId" | "createdAt" | "updatedAt"> & {
    id?: string;
    sessionId?: string;
  }
): Promise<ChatMessageRecord> {
  const now = Date.now();
  const record: ChatMessageRecord = {
    id: message.id ?? crypto.randomUUID(),
    sessionId: message.sessionId ?? DEFAULT_SESSION_ID,
    role: message.role,
    content: message.content,
    screeningCriteria: message.screeningCriteria,
    screeningBadges: message.screeningBadges,
    screeningResults: message.screeningResults,
    totalMatched: message.totalMatched,
    aiProposal: message.aiProposal,
    createdAt: now,
    updatedAt: now,
  };
  await db.chats.put(record);
  return record;
}

export async function clearChatMessages(
  sessionId = DEFAULT_SESSION_ID
): Promise<void> {
  await db.chats.where("sessionId").equals(sessionId).delete();
}

export async function upsertWatchlistItem(
  stock: Stock,
  reason = "",
  tags: string[] = []
): Promise<WatchlistItem> {
  const id = `stock-${stock.code}`;
  const existing = await db.watchlist.get(id);
  const now = Date.now();

  const item: WatchlistItem = {
    id,
    stockCode: stock.code,
    stockName: stock.name,
    sector: stock.sector,
    priceAtSave: stock.price,
    dividendYieldAtSave: stock.dividendYield,
    reason: reason.trim(),
    tags,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.watchlist.put(item);
  return item;
}

export async function updateWatchlistReason(
  id: string,
  reason: string,
  tags?: string[]
): Promise<void> {
  const existing = await db.watchlist.get(id);
  if (!existing) return;
  await db.watchlist.put({
    ...existing,
    reason: reason.trim(),
    tags: tags ?? existing.tags,
    updatedAt: Date.now(),
  });
}

export async function removeWatchlistItem(id: string): Promise<void> {
  await db.watchlist.delete(id);
}
