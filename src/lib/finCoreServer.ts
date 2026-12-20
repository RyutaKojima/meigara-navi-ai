import type { FinCoreAsset, SyncMeta } from "@/types/finCore";
import type { Stock } from "@/types/stock";

const DEFAULT_TIMEOUT_MS = 10_000;
const JP_STOCK_META_KEY = "jquants_jp";

export interface FinCoreConfig {
  baseUrl: string;
  apiKey: string;
}

/**
 * サーバー側環境変数から Fin-core 接続設定を取得する。
 * いずれか未設定の場合は null を返す。
 */
export function getFinCoreConfig(): FinCoreConfig | null {
  const rawUrl = process.env.FIN_CORE_API_URL?.trim();
  const apiKey = process.env.FIN_CORE_READ_API_KEY?.trim();

  if (!rawUrl || !apiKey) {
    return null;
  }

  return {
    baseUrl: rawUrl.replace(/\/+$/, ""),
    apiKey,
  };
}

/**
 * Fin-core API へ Bearer 認証付き・タイムアウト付きで GET リクエストを送信する。
 * エラーメッセージには認証キーを含めない。
 */
export async function fetchFinCoreJson<T>(
  config: FinCoreConfig,
  path: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${config.baseUrl}${normalizedPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Fin-core API がエラーステータスを返しました (${response.status})`
      );
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Fin-core API への接続がタイムアウトしました (${Math.round(timeoutMs / 1000)}秒)`
      );
    }
    if (err instanceof Error) {
      throw new Error(err.message);
    }
    throw new Error("Fin-core API への接続に失敗しました");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * /v1/meta の配列から基準バージョンを算出する。
 * 日本株ソース（key === "jquants_jp"）を優先し、なければ全レコードの最新 updated_at を返す。
 */
export function resolveFinCoreVersion(meta: SyncMeta[]): string | null {
  if (!Array.isArray(meta) || meta.length === 0) {
    return null;
  }

  const jpMeta = meta.find((item) => item.key === JP_STOCK_META_KEY);
  if (jpMeta) {
    const version = jpMeta.version?.trim();
    if (version) return version;
    const updatedAt = jpMeta.updated_at?.trim();
    if (updatedAt) return updatedAt;
  }

  let latestRaw: string | null = null;
  let latestMs = -Infinity;

  for (const item of meta) {
    const raw = item.updated_at?.trim();
    if (!raw) continue;
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) {
      if (parsed > latestMs) {
        latestMs = parsed;
        latestRaw = raw;
      }
    } else if (latestRaw === null || (latestMs === -Infinity && raw > latestRaw)) {
      latestRaw = raw;
    }
  }

  return latestRaw;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function normalizeMarket(market: string | null): string {
  const trimmed = market?.trim();
  if (!trimmed) return "東証";

  const lower = trimmed.toLowerCase();
  if (lower === "prime" || lower.includes("プライム")) return "プライム";
  if (lower === "standard" || lower.includes("スタンダード")) return "スタンダード";
  if (lower === "growth" || lower.includes("グロース")) return "グロース";

  return trimmed;
}

function extractMarketCap(extra: Record<string, unknown> | null): number | null {
  if (!extra) return null;
  const candidate = extra.market_cap ?? extra.marketCap;
  return toFiniteNumberOrNull(candidate);
}

function extractDescription(extra: Record<string, unknown> | null): string {
  if (!extra) return "";
  const candidate = extra.description ?? extra.summary;
  return typeof candidate === "string" ? candidate.trim() : "";
}

/**
 * Fin-core の FinCoreAsset をアプリ内部の Stock 型へ安全に変換する。
 */
export function mapFinCoreAssetToStock(asset: FinCoreAsset): Stock {
  const parsedUpdatedAt = Date.parse(asset.updated_at);
  return {
    id: asset.symbol,
    code: asset.symbol,
    name: asset.name,
    sector: asset.sector?.trim() || "未分類",
    market: normalizeMarket(asset.market),
    price: toFiniteNumberOrNull(asset.price),
    per: toFiniteNumberOrNull(asset.per),
    pbr: toFiniteNumberOrNull(asset.pbr),
    dividendYield: toFiniteNumberOrNull(asset.dividend_yield),
    roe: toFiniteNumberOrNull(asset.roe),
    equityRatio: toFiniteNumberOrNull(asset.equity_ratio),
    revenueGrowth: toFiniteNumberOrNull(asset.sales_growth_rate),
    marketCap: extractMarketCap(asset.extra),
    description: extractDescription(asset.extra),
    dataDate: asset.data_date?.trim() || null,
    updatedAt: Number.isFinite(parsedUpdatedAt) ? parsedUpdatedAt : Date.now(),
  };
}

/**
 * 銘柄配列から最新の data_date（'YYYY-MM-DD'）を算出する。
 */
export function resolveLatestDataDate(assets: FinCoreAsset[]): string | null {
  let latest: string | null = null;
  for (const asset of assets) {
    const date = asset.data_date?.trim();
    if (!date) continue;
    if (latest === null || date > latest) {
      latest = date;
    }
  }
  return latest;
}
