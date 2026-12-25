import { normalizeSearchText, normalizeStockCode } from "./proposalEngine";
import type {
  CriteriaBadge,
  ScreeningCriteria,
  ScreeningResult,
  SortableStockField,
  Stock,
} from "@/types/stock";

const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 10;
const MIN_LIMIT = 1;
const MAX_KEYWORDS = 8;

const SORT_FIELD_LABELS: Record<SortableStockField, string> = {
  price: "株価",
  per: "予想PER",
  pbr: "実績PBR",
  dividendYield: "予想配当利回り",
  roe: "ROE",
  equityRatio: "自己資本比率",
  revenueGrowth: "売上成長率",
  marketCap: "時価総額",
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function toOptionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function toOptionalKeywords(value: unknown): string[] | undefined {
  let parts: string[] = [];
  if (Array.isArray(value)) {
    parts = value.filter((item): item is string => typeof item === "string");
  } else if (typeof value === "string" && value.trim()) {
    parts = value.split(/[,、\n]+/);
  } else {
    return undefined;
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = normalizeSearchText(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= MAX_KEYWORDS) break;
  }

  return result.length > 0 ? result : undefined;
}

function toOptionalExcludeCodes(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const normalized = normalizeStockCode(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result.length > 0 ? result : undefined;
}

const VALID_SORT_FIELDS = new Set<SortableStockField>([
  "price",
  "per",
  "pbr",
  "dividendYield",
  "roe",
  "equityRatio",
  "revenueGrowth",
  "marketCap",
]);

/**
 * Gemini の functionCall.args を安全な ScreeningCriteria 型へ正規化する。
 */
export function normalizeCriteria(
  raw: Record<string, unknown> | undefined
): ScreeningCriteria {
  if (!raw) return {};

  const sortByRaw = typeof raw.sortBy === "string" ? raw.sortBy : undefined;
  const sortBy =
    sortByRaw && VALID_SORT_FIELDS.has(sortByRaw as SortableStockField)
      ? (sortByRaw as SortableStockField)
      : undefined;

  const sortOrder =
    raw.sortOrder === "asc" || raw.sortOrder === "desc"
      ? raw.sortOrder
      : undefined;

  return {
    sector:
      typeof raw.sector === "string" && raw.sector.trim()
        ? raw.sector.trim()
        : undefined,
    market:
      typeof raw.market === "string" && raw.market.trim()
        ? raw.market.trim()
        : undefined,
    minPrice: toOptionalNumber(raw.minPrice),
    maxPrice: toOptionalNumber(raw.maxPrice),
    minPer: toOptionalNumber(raw.minPer),
    maxPer: toOptionalNumber(raw.maxPer),
    minPbr: toOptionalNumber(raw.minPbr),
    maxPbr: toOptionalNumber(raw.maxPbr),
    minDividendYield: toOptionalNumber(raw.minDividendYield),
    maxDividendYield: toOptionalNumber(raw.maxDividendYield),
    minRoe: toOptionalNumber(raw.minRoe),
    maxRoe: toOptionalNumber(raw.maxRoe),
    minEquityRatio: toOptionalNumber(raw.minEquityRatio),
    maxEquityRatio: toOptionalNumber(raw.maxEquityRatio),
    minRevenueGrowth: toOptionalNumber(raw.minRevenueGrowth),
    keywords: toOptionalKeywords(raw.keywords),
    excludeCodes: toOptionalExcludeCodes(raw.excludeCodes),
    sortBy,
    sortOrder,
    limit: toOptionalNumber(raw.limit),
  };
}

function inferDefaultSort(criteria: ScreeningCriteria): {
  sortBy: SortableStockField;
  sortOrder: "asc" | "desc";
} {
  if (criteria.sortBy) {
    const defaultOrder =
      criteria.sortBy === "per" || criteria.sortBy === "pbr" || criteria.sortBy === "price"
        ? "asc"
        : "desc";
    return {
      sortBy: criteria.sortBy,
      sortOrder: criteria.sortOrder ?? defaultOrder,
    };
  }

  if (criteria.minDividendYield !== undefined) {
    return { sortBy: "dividendYield", sortOrder: "desc" };
  }
  if (criteria.minRevenueGrowth !== undefined) {
    return { sortBy: "revenueGrowth", sortOrder: "desc" };
  }
  if (criteria.maxPer !== undefined) {
    return { sortBy: "per", sortOrder: "asc" };
  }
  if (criteria.maxPbr !== undefined) {
    return { sortBy: "pbr", sortOrder: "asc" };
  }
  if (criteria.minRoe !== undefined) {
    return { sortBy: "roe", sortOrder: "desc" };
  }
  if (criteria.minEquityRatio !== undefined) {
    return { sortBy: "equityRatio", sortOrder: "desc" };
  }

  return { sortBy: "dividendYield", sortOrder: "desc" };
}

function matchesNumericRange(
  value: number | null | undefined,
  min?: number,
  max?: number
): boolean {
  if (min === undefined && max === undefined) return true;
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return false;
  }
  if (min !== undefined && value < min) return false;
  if (max !== undefined && value > max) return false;
  return true;
}

/**
 * UI表示用の日本語条件バッジを生成する。
 */
export function formatCriteriaBadges(
  criteria: ScreeningCriteria
): CriteriaBadge[] {
  const badges: CriteriaBadge[] = [];

  if (criteria.sector) {
    badges.push({ label: "業種", value: criteria.sector });
  }
  if (criteria.market) {
    badges.push({ label: "市場", value: criteria.market });
  }

  if (criteria.minPrice !== undefined && criteria.maxPrice !== undefined) {
    badges.push({
      label: "株価",
      value: `${criteria.minPrice.toLocaleString("ja-JP")}〜${criteria.maxPrice.toLocaleString("ja-JP")}円`,
    });
  } else if (criteria.minPrice !== undefined) {
    badges.push({
      label: "株価",
      value: `≥ ${criteria.minPrice.toLocaleString("ja-JP")}円`,
    });
  } else if (criteria.maxPrice !== undefined) {
    badges.push({
      label: "株価",
      value: `≤ ${criteria.maxPrice.toLocaleString("ja-JP")}円`,
    });
  }

  if (criteria.minDividendYield !== undefined && criteria.maxDividendYield !== undefined) {
    badges.push({
      label: "配当利回り",
      value: `${criteria.minDividendYield}%〜${criteria.maxDividendYield}%`,
    });
  } else if (criteria.minDividendYield !== undefined) {
    badges.push({ label: "配当利回り", value: `≥ ${criteria.minDividendYield}%` });
  } else if (criteria.maxDividendYield !== undefined) {
    badges.push({ label: "配当利回り", value: `≤ ${criteria.maxDividendYield}%` });
  }

  if (criteria.minPer !== undefined && criteria.maxPer !== undefined) {
    badges.push({
      label: "予想PER",
      value: `${criteria.minPer}〜${criteria.maxPer}倍`,
    });
  } else if (criteria.minPer !== undefined) {
    badges.push({ label: "予想PER", value: `≥ ${criteria.minPer}倍` });
  } else if (criteria.maxPer !== undefined) {
    badges.push({ label: "予想PER", value: `≤ ${criteria.maxPer}倍` });
  }

  if (criteria.minPbr !== undefined && criteria.maxPbr !== undefined) {
    badges.push({
      label: "実績PBR",
      value: `${criteria.minPbr}〜${criteria.maxPbr}倍`,
    });
  } else if (criteria.minPbr !== undefined) {
    badges.push({ label: "実績PBR", value: `≥ ${criteria.minPbr}倍` });
  } else if (criteria.maxPbr !== undefined) {
    badges.push({ label: "実績PBR", value: `≤ ${criteria.maxPbr}倍` });
  }

  if (criteria.minRoe !== undefined && criteria.maxRoe !== undefined) {
    badges.push({
      label: "ROE",
      value: `${criteria.minRoe}%〜${criteria.maxRoe}%`,
    });
  } else if (criteria.minRoe !== undefined) {
    badges.push({ label: "ROE", value: `≥ ${criteria.minRoe}%` });
  } else if (criteria.maxRoe !== undefined) {
    badges.push({ label: "ROE", value: `≤ ${criteria.maxRoe}%` });
  }

  if (criteria.minEquityRatio !== undefined && criteria.maxEquityRatio !== undefined) {
    badges.push({
      label: "自己資本比率",
      value: `${criteria.minEquityRatio}%〜${criteria.maxEquityRatio}%`,
    });
  } else if (criteria.minEquityRatio !== undefined) {
    badges.push({
      label: "自己資本比率",
      value: `≥ ${criteria.minEquityRatio}%`,
    });
  } else if (criteria.maxEquityRatio !== undefined) {
    badges.push({
      label: "自己資本比率",
      value: `≤ ${criteria.maxEquityRatio}%`,
    });
  }

  if (criteria.minRevenueGrowth !== undefined) {
    badges.push({
      label: "売上成長率",
      value: `≥ ${criteria.minRevenueGrowth}%`,
    });
  }

  if (criteria.keywords && criteria.keywords.length > 0) {
    badges.push({
      label: "キーワード",
      value: criteria.keywords.join("・"),
    });
  }

  if (criteria.excludeCodes && criteria.excludeCodes.length > 0) {
    badges.push({
      label: "除外",
      value: `${criteria.excludeCodes.length}銘柄`,
    });
  }

  const { sortBy, sortOrder } = inferDefaultSort(criteria);
  badges.push({
    label: "並び順",
    value: `${SORT_FIELD_LABELS[sortBy]}${sortOrder === "asc" ? "（低い順）" : "（高い順）"}`,
  });

  return badges;
}

/**
 * ブラウザ側で IndexedDB から取得した銘柄配列に対し、
 * 条件で正確にフィルタ・ソートし上位件数を返す純粋関数。
 */
export function executeScreening(
  stocks: Stock[],
  rawCriteria: ScreeningCriteria
): ScreeningResult {
  const criteria = normalizeCriteria(rawCriteria as Record<string, unknown>);
  const { sortBy, sortOrder } = inferDefaultSort(criteria);
  const clampedLimit = Math.min(
    MAX_LIMIT,
    Math.max(
      MIN_LIMIT,
      Math.round(isFiniteNumber(criteria.limit) ? criteria.limit : DEFAULT_LIMIT)
    )
  );

  const sectorQuery = criteria.sector?.toLowerCase();
  const marketQuery = criteria.market?.toLowerCase();
  const excludeSet = new Set(
    (criteria.excludeCodes ?? []).map((code) => normalizeStockCode(code))
  );
  const keywordQueries = (criteria.keywords ?? [])
    .map((kw) => normalizeSearchText(kw))
    .filter((kw) => kw.length > 0);

  const filtered = stocks.filter((stock) => {
    if (excludeSet.size > 0 && excludeSet.has(normalizeStockCode(stock.code))) {
      return false;
    }
    if (
      sectorQuery &&
      !(stock.sector ?? "").toLowerCase().includes(sectorQuery)
    ) {
      return false;
    }
    if (
      marketQuery &&
      !(stock.market ?? "").toLowerCase().includes(marketQuery)
    ) {
      return false;
    }
    if (keywordQueries.length > 0) {
      const searchable = normalizeSearchText(
        `${stock.code} ${stock.name} ${stock.sector ?? ""} ${stock.description ?? ""}`
      );
      if (!keywordQueries.some((kw) => searchable.includes(kw))) {
        return false;
      }
    }
    if (!matchesNumericRange(stock.price, criteria.minPrice, criteria.maxPrice)) {
      return false;
    }
    if (!matchesNumericRange(stock.per, criteria.minPer, criteria.maxPer)) {
      return false;
    }
    if (!matchesNumericRange(stock.pbr, criteria.minPbr, criteria.maxPbr)) {
      return false;
    }
    if (
      !matchesNumericRange(
        stock.dividendYield,
        criteria.minDividendYield,
        criteria.maxDividendYield
      )
    ) {
      return false;
    }
    if (!matchesNumericRange(stock.roe, criteria.minRoe, criteria.maxRoe)) {
      return false;
    }
    if (
      !matchesNumericRange(
        stock.equityRatio,
        criteria.minEquityRatio,
        criteria.maxEquityRatio
      )
    ) {
      return false;
    }
    if (!matchesNumericRange(stock.revenueGrowth, criteria.minRevenueGrowth)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    const hasA = isFiniteNumber(valA);
    const hasB = isFiniteNumber(valB);

    if (!hasA && !hasB) return 0;
    if (!hasA) return 1;
    if (!hasB) return -1;

    return sortOrder === "asc" ? valA - valB : valB - valA;
  });

  return {
    matchedStocks: sorted.slice(0, clampedLimit),
    totalMatched: filtered.length,
    criteria: {
      ...criteria,
      sortBy,
      sortOrder,
      limit: clampedLimit,
    },
    badges: formatCriteriaBadges({
      ...criteria,
      sortBy,
      sortOrder,
      limit: clampedLimit,
    }),
  };
}
