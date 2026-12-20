"use client";

import {
  db,
  STOCKS_CACHE_VERSION,
  STOCKS_UPDATED_AT_STORAGE_KEY,
  STOCKS_VERSION_STORAGE_KEY,
} from "@/lib/db";
import type {
  StockDataSource,
  StocksMetaApiResponse,
  StocksSnapshotApiResponse,
} from "@/types/finCore";
import type { Stock } from "@/types/stock";

export const FIN_CORE_SYNC_VERSION_KEY = "fin_core_sync_version";
export const STOCKS_SOURCE_STORAGE_KEY = "meigara-navi-ai:stocks-source";
export const STOCKS_DATA_DATE_STORAGE_KEY = "meigara-navi-ai:stocks-data-date";

export interface StockSyncStatus {
  source: StockDataSource;
  configured: boolean;
  count: number;
  version: string | null;
  dataDate: string | null;
  syncedAt: number | null;
  fromCache: boolean;
  usedFallback: boolean;
  notice?: string;
  error?: string;
}

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // localStorage が無効な環境では無視
  }
}

function parseTimestamp(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeSource(value: string | null): StockDataSource {
  return value === "fin-core" ? "fin-core" : "local_fallback";
}

function extractLatestDataDateFromStocks(stocks: Stock[]): string | null {
  let latest: string | null = null;
  for (const stock of stocks) {
    const date = stock.dataDate?.trim();
    if (!date) continue;
    if (latest === null || date > latest) {
      latest = date;
    }
  }
  return latest;
}

async function replaceStocksInDb(stocks: Stock[]): Promise<void> {
  await db.transaction("rw", db.stocks, async () => {
    await db.stocks.clear();
    await db.stocks.bulkPut(stocks);
  });
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body && typeof body.error === "string" && body.error.trim()) {
      return body.error;
    }
  } catch {
    // JSON でないレスポンスは無視
  }
  return `${fallback} (${response.status})`;
}

async function loadLocalFallback(options: {
  configured: boolean;
  usedFallback: boolean;
  notice?: string;
  error?: string;
}): Promise<StockSyncStatus> {
  const response = await fetch("/data/stocks.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`ローカル銘柄データの取得に失敗しました (${response.status})`);
  }

  const stocks = (await response.json()) as Stock[];
  const now = Date.now();
  const dataDate = extractLatestDataDateFromStocks(stocks);

  await replaceStocksInDb(stocks);

  writeStorage(STOCKS_SOURCE_STORAGE_KEY, "local_fallback");
  writeStorage(STOCKS_VERSION_STORAGE_KEY, STOCKS_CACHE_VERSION);
  writeStorage(STOCKS_UPDATED_AT_STORAGE_KEY, String(now));
  writeStorage(STOCKS_DATA_DATE_STORAGE_KEY, dataDate);
  writeStorage(FIN_CORE_SYNC_VERSION_KEY, null);

  return {
    source: "local_fallback",
    configured: options.configured,
    count: stocks.length,
    version: STOCKS_CACHE_VERSION,
    dataDate,
    syncedAt: now,
    fromCache: false,
    usedFallback: options.usedFallback,
    notice: options.notice,
    error: options.error,
  };
}

export function getStoredStockSyncStatus(count: number): StockSyncStatus {
  const source = normalizeSource(readStorage(STOCKS_SOURCE_STORAGE_KEY));
  const version =
    source === "fin-core"
      ? readStorage(FIN_CORE_SYNC_VERSION_KEY)
      : readStorage(STOCKS_VERSION_STORAGE_KEY);
  return {
    source,
    configured: source === "fin-core",
    count,
    version,
    dataDate: readStorage(STOCKS_DATA_DATE_STORAGE_KEY),
    syncedAt: parseTimestamp(readStorage(STOCKS_UPDATED_AT_STORAGE_KEY)),
    fromCache: true,
    usedFallback: false,
  };
}

/**
 * Fin-core API（または未設定時はローカルサンプル JSON）から銘柄データを同期し、
 * バージョン比較のうえ IndexedDB の stocks テーブルを更新する。
 */
export async function syncStockCache(options?: {
  force?: boolean;
}): Promise<StockSyncStatus> {
  const force = Boolean(options?.force);

  if (typeof window === "undefined") {
    return {
      source: "local_fallback",
      configured: false,
      count: 0,
      version: null,
      dataDate: null,
      syncedAt: null,
      fromCache: false,
      usedFallback: false,
    };
  }

  const storedSource = normalizeSource(readStorage(STOCKS_SOURCE_STORAGE_KEY));
  const storedFinCoreVersion = readStorage(FIN_CORE_SYNC_VERSION_KEY);
  const storedLocalVersion = readStorage(STOCKS_VERSION_STORAGE_KEY);
  const storedDataDate = readStorage(STOCKS_DATA_DATE_STORAGE_KEY);
  const storedSyncedAt = parseTimestamp(readStorage(STOCKS_UPDATED_AT_STORAGE_KEY));
  const currentCount = await db.stocks.count();

  try {
    const metaRes = await fetch("/api/stocks/meta", { cache: "no-store" });
    if (!metaRes.ok) {
      throw new Error(
        await readErrorMessage(metaRes, "銘柄メタ情報の取得に失敗しました")
      );
    }

    const meta = (await metaRes.json()) as StocksMetaApiResponse;

    if (meta.configured) {
      const isCacheUpToDate =
        !force &&
        currentCount > 0 &&
        storedSource === "fin-core" &&
        meta.version !== null &&
        storedFinCoreVersion === meta.version;

      if (isCacheUpToDate) {
        return {
          source: "fin-core",
          configured: true,
          count: currentCount,
          version: storedFinCoreVersion,
          dataDate: storedDataDate,
          syncedAt: storedSyncedAt,
          fromCache: true,
          usedFallback: false,
          notice: "キャッシュは最新バージョンと一致しています。",
        };
      }

      const snapshotRes = await fetch("/api/stocks/snapshot", {
        cache: "no-store",
      });
      if (!snapshotRes.ok) {
        throw new Error(
          await readErrorMessage(
            snapshotRes,
            "銘柄スナップショットの取得に失敗しました"
          )
        );
      }

      const snapshot = (await snapshotRes.json()) as StocksSnapshotApiResponse;

      if (
        snapshot.configured &&
        Array.isArray(snapshot.assets) &&
        snapshot.assets.length > 0
      ) {
        const now = Date.now();
        const nextVersion =
          meta.version ?? snapshot.version ?? snapshot.latestUpdatedAt ?? null;
        const nextDataDate =
          snapshot.latestDataDate ??
          extractLatestDataDateFromStocks(snapshot.assets);

        await replaceStocksInDb(snapshot.assets);

        writeStorage(STOCKS_SOURCE_STORAGE_KEY, "fin-core");
        writeStorage(FIN_CORE_SYNC_VERSION_KEY, nextVersion);
        writeStorage(STOCKS_DATA_DATE_STORAGE_KEY, nextDataDate);
        writeStorage(STOCKS_UPDATED_AT_STORAGE_KEY, String(now));

        return {
          source: "fin-core",
          configured: true,
          count: snapshot.assets.length,
          version: nextVersion,
          dataDate: nextDataDate,
          syncedAt: now,
          fromCache: false,
          usedFallback: false,
          notice: force
            ? `Fin-core から ${snapshot.assets.length} 銘柄を強制同期しました。`
            : `Fin-core から ${snapshot.assets.length} 銘柄を更新しました。`,
        };
      }

      // Fin-core 側が 0件（データ未投入）の場合のフォールバック
      if (currentCount > 0) {
        return {
          source: storedSource,
          configured: true,
          count: currentCount,
          version:
            storedSource === "fin-core"
              ? storedFinCoreVersion
              : storedLocalVersion,
          dataDate: storedDataDate,
          syncedAt: storedSyncedAt,
          fromCache: true,
          usedFallback: true,
          notice:
            "Fin-core 側の銘柄データが0件のため、既存のキャッシュを維持しました。",
        };
      }

      return await loadLocalFallback({
        configured: true,
        usedFallback: true,
        notice:
          "Fin-core 側の銘柄データが0件のため、ローカルサンプルへフォールバックしました。",
      });
    }

    // 環境変数未設定時（local_fallback）
    if (
      !force &&
      currentCount > 0 &&
      storedSource === "local_fallback" &&
      storedLocalVersion === STOCKS_CACHE_VERSION
    ) {
      return {
        source: "local_fallback",
        configured: false,
        count: currentCount,
        version: storedLocalVersion,
        dataDate: storedDataDate,
        syncedAt: storedSyncedAt,
        fromCache: true,
        usedFallback: false,
      };
    }

    return await loadLocalFallback({
      configured: false,
      usedFallback: false,
      notice: force ? "ローカルサンプルを再読み込みしました。" : undefined,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "銘柄データの同期に失敗しました。";

    if (currentCount > 0) {
      return {
        source: storedSource,
        configured: storedSource === "fin-core",
        count: currentCount,
        version:
          storedSource === "fin-core"
            ? storedFinCoreVersion
            : storedLocalVersion,
        dataDate: storedDataDate,
        syncedAt: storedSyncedAt,
        fromCache: true,
        usedFallback: true,
        notice: "既存のキャッシュを維持して利用を継続しています。",
        error: message,
      };
    }

    try {
      return await loadLocalFallback({
        configured: false,
        usedFallback: true,
        notice:
          "リモート取得に失敗したため、ローカルサンプルへフォールバックしました。",
        error: message,
      });
    } catch {
      throw new Error(message);
    }
  }
}
