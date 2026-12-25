import type {
  AiProposalBundle,
  CriteriaBadge,
  ScreeningCriteria,
  Stock,
} from "./stock";

export type RiskTolerance = "low" | "medium" | "high";
export type InvestmentHorizon = "short" | "medium" | "long";
export type ChatMode = "auto" | "proposal" | "screening";

export interface WatchlistContextItem {
  stockCode: string;
  stockName: string;
  sector: string;
  reason: string;
}

export interface UserProfile {
  /** 固定ID（単一ユーザー構成のため "default"） */
  id: string;
  /** リスク許容度 */
  riskTolerance: RiskTolerance;
  /** 想定投資期間 */
  investmentHorizon: InvestmentHorizon;
  /** 重視する投資軸（例: "高配当", "財務健全性", "割安", "成長性"） */
  priorities: string[];
  /** 投資予算メモ */
  budgetNote: string;
  /** 自由記述メモ（避けたい業種、学びたいテーマなど） */
  freeNote: string;
  /** 更新日時（UNIXタイムスタンプ ミリ秒） */
  updatedAt: number;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessageRecord {
  id: string;
  sessionId: string;
  role: ChatRole;
  content: string;
  screeningCriteria?: ScreeningCriteria;
  screeningBadges?: CriteriaBadge[];
  screeningResults?: Stock[];
  totalMatched?: number;
  aiProposal?: AiProposalBundle;
  createdAt: number;
  updatedAt: number;
}

export interface WatchlistItem {
  /** `stock-${stockCode}` 形式 */
  id: string;
  stockCode: string;
  stockName: string;
  sector: string;
  priceAtSave: number | null;
  dividendYieldAtSave: number | null;
  reason: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export const RISK_TOLERANCE_LABELS: Record<RiskTolerance, string> = {
  low: "安定重視（低リスク）",
  medium: "バランス（中リスク）",
  high: "積極成長（高リスク）",
};

export const INVESTMENT_HORIZON_LABELS: Record<InvestmentHorizon, string> = {
  short: "短期（〜1年）",
  medium: "中期（1〜5年）",
  long: "長期（5年以上）",
};

export const PRIORITY_OPTIONS = [
  "高配当・インカム",
  "財務健全性（潰れにくさ）",
  "割安（低PER・低PBR）",
  "成長性（売上・利益拡大）",
  "資本効率（高ROE）",
  "株主優待・身近な企業",
  "景気変動への耐性",
] as const;

export const DEFAULT_PROFILE_ID = "default";
export const DEFAULT_SESSION_ID = "main";
