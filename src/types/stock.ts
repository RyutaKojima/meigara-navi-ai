export type MarketDivision = "プライム" | "スタンダード" | "グロース";

export interface Stock {
  /** 同期・IndexedDB主キー（証券コードと同一） */
  id: string;
  /** 証券コード（例: "7203"） */
  code: string;
  /** 銘柄名 */
  name: string;
  /** 東証33業種等の業種分類 */
  sector: string;
  /** 市場区分 */
  market: MarketDivision | string;
  /** 株価（円）。未取得の場合は null */
  price: number | null;
  /** 予想PER（倍）。赤字等で算出不可の場合は null */
  per: number | null;
  /** 実績PBR（倍）。債務超過等で算出不可の場合は null */
  pbr: number | null;
  /** 予想配当利回り（%）。未取得の場合は null */
  dividendYield: number | null;
  /** ROE（自己資本利益率、%）。算出不可の場合は null */
  roe: number | null;
  /** 自己資本比率（%）。銀行・保険等は業種特性上低め */
  equityRatio: number | null;
  /** 売上高成長率（前年比 %） */
  revenueGrowth: number | null;
  /** 時価総額（億円）。未取得の場合は null */
  marketCap: number | null;
  /** 事業概要（初心者向けの平易な説明） */
  description: string;
  /** データ基準日（'YYYY-MM-DD'） */
  dataDate?: string | null;
  /** 更新日時（UNIXタイムスタンプ ミリ秒） */
  updatedAt: number;
}

export type SortableStockField =
  | "price"
  | "per"
  | "pbr"
  | "dividendYield"
  | "roe"
  | "equityRatio"
  | "revenueGrowth"
  | "marketCap";

export interface ScreeningCriteria {
  sector?: string;
  market?: MarketDivision | string;
  minPrice?: number;
  maxPrice?: number;
  minPer?: number;
  maxPer?: number;
  minPbr?: number;
  maxPbr?: number;
  minDividendYield?: number;
  maxDividendYield?: number;
  minRoe?: number;
  maxRoe?: number;
  minEquityRatio?: number;
  maxEquityRatio?: number;
  minRevenueGrowth?: number;
  sortBy?: SortableStockField;
  sortOrder?: "asc" | "desc";
  limit?: number;
}

export interface CriteriaBadge {
  label: string;
  value: string;
}

export interface ScreeningResult {
  matchedStocks: Stock[];
  totalMatched: number;
  criteria: ScreeningCriteria;
  badges: CriteriaBadge[];
}
