import type { Stock } from "./stock";

export type AssetType = "stock" | "etf" | "reit" | "mutual_fund";

export interface FinCoreAsset {
  id: string; // 例: 'JP:7203'
  symbol: string; // 例: '7203'
  name: string;
  asset_type: AssetType;
  country: string; // 例: 'JP'
  currency: string; // 例: 'JPY'
  market: string | null;
  sector: string | null;
  price: number | null;
  per: number | null;
  pbr: number | null;
  dividend_yield: number | null;
  roe: number | null;
  equity_ratio: number | null;
  sales_growth_rate: number | null;
  expense_ratio: number | null;
  net_assets: number | null;
  extra: Record<string, unknown> | null;
  data_date: string | null; // 'YYYY-MM-DD'
  updated_at: string; // ISO 8601
}

export interface SyncMeta {
  key: string; // 例: 'jquants_jp'
  version: string; // ISO 8601
  asset_count: number;
  updated_at: string; // ISO 8601
}

export interface MetaResponse {
  meta: SyncMeta[];
}

export interface AssetSnapshotResponse {
  meta: {
    count: number;
    latest_updated_at: string | null;
    filters: {
      country: string[] | null;
      asset_type: AssetType[] | null;
    };
  };
  assets: FinCoreAsset[];
}

export type StockDataSource = "fin-core" | "local_fallback";

export interface StocksMetaApiResponse {
  configured: boolean;
  source: StockDataSource;
  version: string | null;
  meta: SyncMeta[];
}

export interface StocksSnapshotApiResponse {
  configured: boolean;
  source: StockDataSource;
  version: string | null;
  latestUpdatedAt: string | null;
  latestDataDate: string | null;
  count: number;
  assets: Stock[];
}
