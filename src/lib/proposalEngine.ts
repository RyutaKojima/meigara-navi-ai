import type {
  AiProposalBundle,
  SortableStockField,
  Stock,
  StockProposalItem,
} from "@/types/stock";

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

const FULL_CATALOG_THRESHOLD = 80;
const DEFAULT_LOOKUP_LIMIT = 10;
const MAX_LOOKUP_LIMIT = 20;
const DEFAULT_SUMMARY_LIMIT = 20;
const MAX_SUMMARY_LIMIT = 30;
const MAX_PROPOSALS = 6;
const MAX_AXES = 6;
const MAX_STRENGTHS = 6;
const MAX_RISKS = 6;
const MAX_CHECKPOINTS = 6;
const MAX_TAGS = 4;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clampLimit(value: unknown, defaultVal: number, maxVal: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return defaultVal;
  return Math.min(maxVal, Math.max(1, Math.round(num)));
}

export function normalizeSearchText(text: string): string {
  return text.normalize("NFKC").trim().toLowerCase();
}

export function normalizeStockCode(code: string): string {
  return code
    .normalize("NFKC")
    .trim()
    .toUpperCase()
    .replace(/^JP:/, "")
    .replace(/\.T$/, "")
    .trim();
}

function normalizeStringList(
  raw: unknown,
  options: { maxItems: number; splitInlineCommas?: boolean }
): string[] {
  let parts: string[] = [];

  if (Array.isArray(raw)) {
    parts = raw.flatMap((entry) => {
      if (typeof entry !== "string") return [];
      return [entry];
    });
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*・•]\s*/, "").replace(/^\d+[.)]\s*/, ""))
      .filter((line) => line.trim().length > 0);
    if (options.splitInlineCommas && lines.length === 1) {
      parts = lines[0].split(/[,、]+/);
    } else {
      parts = lines;
    }
  } else {
    return [];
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
    if (result.length >= options.maxItems) break;
  }
  return result;
}

function normalizeTextField(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

export interface ToolStockOutput {
  code: string;
  name: string;
  sector: string;
  market: string;
  priceYen: number | null;
  per: number | null;
  pbr: number | null;
  dividendYieldPercent: number | null;
  roePercent: number | null;
  equityRatioPercent: number | null;
  revenueGrowthPercent: number | null;
  marketCapHundredMillionYen: number | null;
  businessSummary: string;
  dataDate: string | null;
}

export function formatStockForToolOutput(stock: Stock): ToolStockOutput {
  return {
    code: stock.code,
    name: stock.name,
    sector: stock.sector,
    market: stock.market,
    priceYen: stock.price,
    per: stock.per,
    pbr: stock.pbr,
    dividendYieldPercent: stock.dividendYield,
    roePercent: stock.roe,
    equityRatioPercent: stock.equityRatio,
    revenueGrowthPercent: stock.revenueGrowth,
    marketCapHundredMillionYen: stock.marketCap,
    businessSummary: stock.description,
    dataDate: stock.dataDate ?? null,
  };
}

interface CompactCatalogStock {
  code: string;
  name: string;
  sector: string;
  priceYen: number | null;
  dividendYieldPercent: number | null;
  per: number | null;
  pbr: number | null;
  roePercent: number | null;
  equityRatioPercent: number | null;
  revenueGrowthPercent: number | null;
  businessSummary: string;
}

function formatCompactCatalogStock(stock: Stock): CompactCatalogStock {
  return {
    code: stock.code,
    name: stock.name,
    sector: stock.sector,
    priceYen: stock.price,
    dividendYieldPercent: stock.dividendYield,
    per: stock.per,
    pbr: stock.pbr,
    roePercent: stock.roe,
    equityRatioPercent: stock.equityRatio,
    revenueGrowthPercent: stock.revenueGrowth,
    businessSummary: stock.description,
  };
}

function buildSearchableText(stock: Stock): string {
  return normalizeSearchText(
    `${stock.code} ${stock.name} ${stock.sector} ${stock.description}`
  );
}

function compareByMarketCapDesc(a: Stock, b: Stock): number {
  const valA = a.marketCap;
  const valB = b.marketCap;
  const hasA = isFiniteNumber(valA);
  const hasB = isFiniteNumber(valB);
  if (!hasA && !hasB) return 0;
  if (!hasA) return 1;
  if (!hasB) return -1;
  return valB - valA;
}

function scoreStockMatch(stock: Stock, queryNorm: string): number {
  const codeNorm = normalizeSearchText(stock.code);
  const nameNorm = normalizeSearchText(stock.name);
  const sectorNorm = normalizeSearchText(stock.sector ?? "");
  const descNorm = normalizeSearchText(stock.description ?? "");

  if (codeNorm === queryNorm) return 4;
  if (nameNorm === queryNorm || nameNorm.startsWith(queryNorm)) return 3;
  if (nameNorm.includes(queryNorm)) return 2;
  if (sectorNorm.includes(queryNorm) || descNorm.includes(queryNorm)) return 1;
  return 0;
}

export interface LookupStocksResult {
  totalDatasetCount: number;
  returnedCount: number;
  stocks: ToolStockOutput[];
  notFoundCodes: string[];
  unmatchedQueries: string[];
}

export function executeLookupStocks(
  stocks: Stock[],
  rawArgs: Record<string, unknown> | undefined
): LookupStocksResult {
  const args = rawArgs ?? {};
  const rawCodes = normalizeStringList(args.codes, {
    maxItems: MAX_LOOKUP_LIMIT,
    splitInlineCommas: true,
  });
  const normalizedCodes = rawCodes
    .map(normalizeStockCode)
    .filter((code) => code.length > 0);
  const queries = normalizeStringList(args.queries, {
    maxItems: MAX_LOOKUP_LIMIT,
    splitInlineCommas: true,
  });
  const sectorQuery =
    typeof args.sector === "string" && args.sector.trim()
      ? normalizeSearchText(args.sector)
      : "";
  const limit = clampLimit(args.limit, DEFAULT_LOOKUP_LIMIT, MAX_LOOKUP_LIMIT);

  const byCode = new Map<string, Stock>();
  for (const stock of stocks) {
    byCode.set(normalizeStockCode(stock.code), stock);
  }

  const matchedMap = new Map<string, { stock: Stock; score: number }>();
  const notFoundCodes: string[] = [];

  for (const code of normalizedCodes) {
    const found = byCode.get(code);
    if (!found) {
      notFoundCodes.push(code);
      continue;
    }
    const existing = matchedMap.get(found.code);
    if (!existing || existing.score < 5) {
      matchedMap.set(found.code, { stock: found, score: 5 });
    }
  }

  const sectorPool = sectorQuery
    ? stocks.filter((s) => normalizeSearchText(s.sector ?? "").includes(sectorQuery))
    : stocks;

  const unmatchedQueries: string[] = [];

  for (const query of queries) {
    const queryNorm = normalizeSearchText(query);
    if (!queryNorm) continue;
    const queryCode = normalizeStockCode(query);

    let matchedAny = false;
    for (const stock of sectorPool) {
      const score =
        normalizeStockCode(stock.code) === queryCode
          ? 4
          : scoreStockMatch(stock, queryNorm);
      if (score <= 0) continue;

      matchedAny = true;
      const existing = matchedMap.get(stock.code);
      if (!existing || score > existing.score) {
        matchedMap.set(stock.code, { stock, score });
      }
    }

    if (!matchedAny) {
      unmatchedQueries.push(query);
    }
  }

  // codes / queries 未指定で sector だけ指定された場合
  if (normalizedCodes.length === 0 && queries.length === 0 && sectorQuery) {
    for (const stock of sectorPool) {
      matchedMap.set(stock.code, { stock, score: 1 });
    }
  }

  const ordered = Array.from(matchedMap.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return compareByMarketCapDesc(a.stock, b.stock);
    })
    .slice(0, limit)
    .map((entry) => formatStockForToolOutput(entry.stock));

  return {
    totalDatasetCount: stocks.length,
    returnedCount: ordered.length,
    stocks: ordered,
    notFoundCodes,
    unmatchedQueries,
  };
}

export interface UniverseSummaryResult {
  totalDatasetCount: number;
  catalogMode: "full_catalog" | "filtered_top";
  matchedCount: number;
  returnedCount: number;
  sectorBreakdown: Array<{ sector: string; count: number }>;
  marketBreakdown: Array<{ market: string; count: number }>;
  stocks: CompactCatalogStock[];
}

export function executeUniverseSummary(
  stocks: Stock[],
  rawArgs: Record<string, unknown> | undefined
): UniverseSummaryResult {
  const args = rawArgs ?? {};
  const sectorQuery =
    typeof args.sector === "string" && args.sector.trim()
      ? normalizeSearchText(args.sector)
      : "";
  const keywordQuery =
    typeof args.keyword === "string" && args.keyword.trim()
      ? normalizeSearchText(args.keyword)
      : "";
  const sortByRaw = typeof args.sortBy === "string" ? args.sortBy : undefined;
  const sortBy: SortableStockField =
    sortByRaw && VALID_SORT_FIELDS.has(sortByRaw as SortableStockField)
      ? (sortByRaw as SortableStockField)
      : "marketCap";
  const sortOrder: "asc" | "desc" =
    sortByRaw && (sortBy === "per" || sortBy === "pbr" || sortBy === "price")
      ? "asc"
      : "desc";
  const limit = clampLimit(args.limit, DEFAULT_SUMMARY_LIMIT, MAX_SUMMARY_LIMIT);

  const sectorCounts = new Map<string, number>();
  const marketCounts = new Map<string, number>();
  for (const stock of stocks) {
    const sector = stock.sector?.trim() || "未分類";
    sectorCounts.set(sector, (sectorCounts.get(sector) ?? 0) + 1);
    const market = stock.market?.trim() || "不明";
    marketCounts.set(market, (marketCounts.get(market) ?? 0) + 1);
  }

  const sectorBreakdown = Array.from(sectorCounts.entries())
    .map(([sector, count]) => ({ sector, count }))
    .sort((a, b) => b.count - a.count || a.sector.localeCompare(b.sector, "ja"));

  const marketBreakdown = Array.from(marketCounts.entries())
    .map(([market, count]) => ({ market, count }))
    .sort((a, b) => b.count - a.count || a.market.localeCompare(b.market, "ja"));

  const sortStocks = (list: Stock[]) =>
    [...list].sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      const hasA = isFiniteNumber(valA);
      const hasB = isFiniteNumber(valB);
      if (!hasA && !hasB) return 0;
      if (!hasA) return 1;
      if (!hasB) return -1;
      return sortOrder === "asc" ? valA - valB : valB - valA;
    });

  const isFullCatalog =
    stocks.length <= FULL_CATALOG_THRESHOLD && !sectorQuery && !keywordQuery;

  if (isFullCatalog) {
    const ordered = sortStocks(stocks);
    return {
      totalDatasetCount: stocks.length,
      catalogMode: "full_catalog",
      matchedCount: ordered.length,
      returnedCount: ordered.length,
      sectorBreakdown,
      marketBreakdown,
      stocks: ordered.map(formatCompactCatalogStock),
    };
  }

  const filtered = stocks.filter((stock) => {
    if (
      sectorQuery &&
      !normalizeSearchText(stock.sector ?? "").includes(sectorQuery)
    ) {
      return false;
    }
    if (keywordQuery && !buildSearchableText(stock).includes(keywordQuery)) {
      return false;
    }
    return true;
  });

  const ordered = sortStocks(filtered).slice(0, limit);

  return {
    totalDatasetCount: stocks.length,
    catalogMode: "filtered_top",
    matchedCount: filtered.length,
    returnedCount: ordered.length,
    sectorBreakdown,
    marketBreakdown,
    stocks: ordered.map(formatCompactCatalogStock),
  };
}

export interface BuildProposalResult {
  bundle: AiProposalBundle | null;
  matchedCodes: string[];
  missingCodes: string[];
  error?: string;
}

export function buildAiProposalBundle(
  stocks: Stock[],
  rawArgs: Record<string, unknown> | undefined
): BuildProposalResult {
  const args = rawArgs ?? {};
  const rawProposals = Array.isArray(args.proposals) ? args.proposals : [];

  if (rawProposals.length === 0) {
    return {
      bundle: null,
      matchedCodes: [],
      missingCodes: [],
      error:
        "proposals 配列が空でした。少なくとも1銘柄以上の詳細提案を含めて再度 present_stock_proposals を呼び出してください。",
    };
  }

  const byCode = new Map<string, Stock>();
  const byName = new Map<string, Stock>();
  for (const stock of stocks) {
    byCode.set(normalizeStockCode(stock.code), stock);
    const normName = normalizeSearchText(stock.name);
    if (normName && !byName.has(normName)) {
      byName.set(normName, stock);
    }
  }

  const matchedCodes: string[] = [];
  const missingCodes: string[] = [];
  const proposals: StockProposalItem[] = [];

  for (const entry of rawProposals) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;

    const rawCode = normalizeTextField(item.code);
    const rawName = normalizeTextField(item.name);
    if (!rawCode && !rawName) continue;

    const normalizedCode = rawCode ? normalizeStockCode(rawCode) : "";
    let dbStock = normalizedCode ? byCode.get(normalizedCode) : undefined;
    if (!dbStock && rawName) {
      dbStock = byName.get(normalizeSearchText(rawName));
    }

    const code = dbStock ? dbStock.code : normalizedCode || "—";
    const name = dbStock ? dbStock.name : rawName || code;
    const sector = dbStock
      ? dbStock.sector
      : normalizeTextField(item.sector) || "業種未指定";

    if (dbStock) {
      matchedCodes.push(dbStock.code);
    } else {
      missingCodes.push(code !== "—" ? code : name);
    }

    const headline =
      normalizeTextField(item.headline) || `${name}の定性・定量バランス`;
    const fitReason =
      normalizeTextField(item.fitReason) ||
      "ご要望・投資方針に照らし、確認候補として抽出しました。";
    const qualitativeStrengths = normalizeStringList(item.qualitativeStrengths, {
      maxItems: MAX_STRENGTHS,
    });
    const quantitativeReading =
      normalizeTextField(item.quantitativeReading) ||
      (dbStock
        ? "収録されている主要財務指標を事業特性とあわせて確認してください。"
        : "データベース未収録のため、最新の決算短信・有価証券報告書等で定量指標をご確認ください。");
    const risksAndCounterpoints = normalizeStringList(
      item.risksAndCounterpoints,
      { maxItems: MAX_RISKS }
    );
    const checkpoints = normalizeStringList(item.checkpoints, {
      maxItems: MAX_CHECKPOINTS,
    });
    const tags = normalizeStringList(item.tags, {
      maxItems: MAX_TAGS,
      splitInlineCommas: true,
    });
    const watchlistMemoDraft =
      normalizeTextField(item.watchlistMemoDraft) || headline;

    proposals.push({
      code,
      name,
      sector,
      stock: dbStock ?? null,
      inDatabase: Boolean(dbStock),
      headline,
      fitReason,
      qualitativeStrengths,
      quantitativeReading,
      risksAndCounterpoints,
      checkpoints,
      tags,
      watchlistMemoDraft,
    });

    if (proposals.length >= MAX_PROPOSALS) break;
  }

  if (proposals.length === 0) {
    return {
      bundle: null,
      matchedCodes: [],
      missingCodes: [],
      error:
        "有効な銘柄提案が含まれていませんでした。code または name を含めて再度 present_stock_proposals を呼び出してください。",
    };
  }

  const title = normalizeTextField(args.title) || "AI個別銘柄提案";
  const summary = normalizeTextField(args.summary);
  const selectionAxes = normalizeStringList(args.selectionAxes, {
    maxItems: MAX_AXES,
    splitInlineCommas: true,
  });

  return {
    bundle: {
      title,
      summary,
      selectionAxes,
      proposals,
    },
    matchedCodes,
    missingCodes,
  };
}
