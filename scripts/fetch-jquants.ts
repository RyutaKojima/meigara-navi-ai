/**
 * J-Quants API (Free) から日本株データを取得し、
 * public/data/stocks.json と同一フォーマットの JSON を生成する雛形スクリプト。
 *
 * 使い方（将来的に .env.local へリフレッシュトークン等を設定後に実行）:
 *   JQUANTS_REFRESH_TOKEN="your-refresh-token" npx tsx scripts/fetch-jquants.ts
 *
 * 補足:
 * - J-Quants API Free プランでは直近12週間より前の遅延データ（日次株価等）や
 *   財務情報（/v1/fins/statements）にレート制限があります。
 * - 大量銘柄を一括取得する場合はリクエスト間に sleep を入れてください。
 * - API仕様が変更されることがあるため、実行前に公式ドキュメントを確認してください。
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { MarketDivision, Stock } from "../src/types/stock";

const JQUANTS_BASE_URL = "https://api.jquants.com/v1";
const OUTPUT_PATH = path.resolve(process.cwd(), "public/data/stocks.json");

interface JQuantsListedInfo {
  Code: string; // 5桁（末尾0）例: "72030"
  CompanyName: string;
  Sector33CodeName: string;
  MarketCodeName: string;
}

interface JQuantsDailyQuote {
  Code: string;
  Date: string;
  Close: number | null;
}

interface JQuantsStatement {
  LocalCode: string;
  NetSales?: string;
  Profit?: string;
  Equity?: string;
  EquityToAssetRatio?: string;
  EarningsPerShare?: string;
  BookValuePerShare?: string;
  ForecastDividendPerShareAnnual?: string;
  ForecastEarningsPerShare?: string;
  NumberOfIssuedAndOutstandingSharesAtTheEndOfFiscalYearIncludingTreasuryStock?: string;
}

async function getIdToken(refreshToken: string): Promise<string> {
  const res = await fetch(
    `${JQUANTS_BASE_URL}/token/auth_refresh?refreshtoken=${encodeURIComponent(refreshToken)}`,
    { method: "POST" }
  );
  if (!res.ok) {
    throw new Error(`J-Quants IDトークン取得に失敗しました: ${res.status}`);
  }
  const data = (await res.json()) as { idToken: string };
  return data.idToken;
}

async function fetchJson<T>(endpoint: string, idToken: string): Promise<T> {
  const res = await fetch(`${JQUANTS_BASE_URL}${endpoint}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    throw new Error(`GET ${endpoint} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

function normalizeMarket(marketName: string): MarketDivision {
  if (marketName.includes("グロース")) return "グロース";
  if (marketName.includes("スタンダード")) return "スタンダード";
  return "プライム";
}

function toNumberOrNull(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * 取得済みデータをアプリ共通の Stock 型へ変換するマッパー。
 */
function mapToStock(
  info: JQuantsListedInfo,
  quote: JQuantsDailyQuote | undefined,
  statement: JQuantsStatement | undefined,
  prevStatement: JQuantsStatement | undefined
): Stock | null {
  const price = quote?.Close ?? null;
  if (!price || price <= 0) return null;

  const code = info.Code.slice(0, 4);
  const epsForecast = toNumberOrNull(statement?.ForecastEarningsPerShare);
  const epsActual = toNumberOrNull(statement?.EarningsPerShare);
  const bps = toNumberOrNull(statement?.BookValuePerShare);
  const divForecast = toNumberOrNull(statement?.ForecastDividendPerShareAnnual) ?? 0;
  const equityRatioRaw = toNumberOrNull(statement?.EquityToAssetRatio);
  const profit = toNumberOrNull(statement?.Profit);
  const equity = toNumberOrNull(statement?.Equity);
  const netSales = toNumberOrNull(statement?.NetSales);
  const prevNetSales = toNumberOrNull(prevStatement?.NetSales);
  const shares = toNumberOrNull(
    statement?.NumberOfIssuedAndOutstandingSharesAtTheEndOfFiscalYearIncludingTreasuryStock
  );

  const perBase = epsForecast ?? epsActual;
  const per = perBase && perBase > 0 ? round(price / perBase, 1) : null;
  const pbr = bps && bps > 0 ? round(price / bps, 2) : null;
  const dividendYield = round((divForecast / price) * 100, 2);
  const roe =
    profit !== null && equity !== null && equity > 0
      ? round((profit / equity) * 100, 1)
      : null;
  const equityRatio =
    equityRatioRaw !== null ? round(equityRatioRaw * 100, 1) : null;
  const revenueGrowth =
    netSales !== null && prevNetSales !== null && prevNetSales > 0
      ? round(((netSales - prevNetSales) / prevNetSales) * 100, 1)
      : null;
  const marketCap = shares ? Math.round((price * shares) / 100_000_000) : 0;

  return {
    id: code,
    code,
    name: info.CompanyName,
    sector: info.Sector33CodeName,
    market: normalizeMarket(info.MarketCodeName),
    price,
    per,
    pbr,
    dividendYield,
    roe,
    equityRatio,
    revenueGrowth,
    marketCap,
    description: `${info.Sector33CodeName}（${normalizeMarket(info.MarketCodeName)}市場）の上場企業。`,
    updatedAt: Date.now(),
  };
}

async function main() {
  const refreshToken = process.env.JQUANTS_REFRESH_TOKEN;
  if (!refreshToken) {
    console.log(
      [
        "JQUANTS_REFRESH_TOKEN が未設定のため、処理を中断しました。",
        "このスクリプトは将来 J-Quants API (Free) から stocks.json を更新するための雛形です。",
        "実行例: JQUANTS_REFRESH_TOKEN=\"<token>\" npx tsx scripts/fetch-jquants.ts",
      ].join("\n")
    );
    return;
  }

  const targetCodes = (process.env.JQUANTS_TARGET_CODES ?? "7203,8306,8058,9432,2914")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  const idToken = await getIdToken(refreshToken);
  const listed = await fetchJson<{ info: JQuantsListedInfo[] }>(
    "/listed/info",
    idToken
  );

  const results: Stock[] = [];
  for (const code4 of targetCodes) {
    const code5 = `${code4}0`;
    const info = listed.info.find((row) => row.Code === code5);
    if (!info) continue;

    // レート制限回避のため適宜ウェイトを入れる
    await new Promise((r) => setTimeout(r, 250));

    const [quotesRes, stmtsRes] = await Promise.all([
      fetchJson<{ daily_quotes: JQuantsDailyQuote[] }>(
        `/prices/daily_quotes?code=${code5}`,
        idToken
      ),
      fetchJson<{ statements: JQuantsStatement[] }>(
        `/fins/statements?code=${code5}`,
        idToken
      ),
    ]);

    const latestQuote = quotesRes.daily_quotes.at(-1);
    const latestStmt = stmtsRes.statements.at(-1);
    const prevStmt = stmtsRes.statements.at(-2);

    const mapped = mapToStock(info, latestQuote, latestStmt, prevStmt);
    if (mapped) {
      results.push(mapped);
    }
  }

  if (results.length === 0) {
    throw new Error("変換できる銘柄データがありませんでした。");
  }

  await writeFile(OUTPUT_PATH, JSON.stringify(results, null, 2), "utf8");
  console.log(`${results.length} 件の銘柄データを ${OUTPUT_PATH} へ出力しました。`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
