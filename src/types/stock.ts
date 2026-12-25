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
  keywords?: string[];
  excludeCodes?: string[];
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

export interface StockProposalItem {
  code: string;
  name: string;
  sector: string;
  /** DB収録時は実データでハイドレート。未収録時は null */
  stock: Stock | null;
  inDatabase: boolean;
  /** 一言の着眼点・ポジション要約 */
  headline: string;
  /** ユーザー要望・投資方針・ウォッチリストとの接点 */
  fitReason: string;
  /** 定性面の強み・競争優位性 */
  qualitativeStrengths: string[];
  /** DBの定量指標を事業・業種文脈で読み解く解説 */
  quantitativeReading: string;
  /** 懸念点・反論視点・シナリオ崩れの条件 */
  risksAndCounterpoints: string[];
  /** 決算短信・IRで確認すべき具体的チェックポイント */
  checkpoints: string[];
  /** 定性タグ（2〜4個） */
  tags: string[];
  /** ウォッチリスト保存用の初期メモ案 */
  watchlistMemoDraft: string;
}

export interface AiProposalBundle {
  title: string;
  summary: string;
  selectionAxes: string[];
  proposals: StockProposalItem[];
}
