"use client";

import type { Content } from "@google/genai";
import { getStoredApiKey, getStoredModel } from "./apiKeyStorage";
import { getAllCachedStocks } from "./db";
import {
  buildAiProposalBundle,
  executeLookupStocks,
  executeUniverseSummary,
  formatStockForToolOutput,
} from "./proposalEngine";
import { executeScreening, normalizeCriteria } from "./screener";
import {
  GET_UNIVERSE_SUMMARY_TOOL_NAME,
  LOOKUP_STOCKS_TOOL_NAME,
  PRESENT_PROPOSALS_TOOL_NAME,
  SCREEN_STOCKS_TOOL_NAME,
} from "./toolNames";
import type { StockDataSource } from "@/types/finCore";
import type {
  AiProposalBundle,
  CriteriaBadge,
  ScreeningCriteria,
  Stock,
} from "@/types/stock";
import type {
  ChatMessageRecord,
  ChatMode,
  UserProfile,
  WatchlistContextItem,
} from "@/types/user";

interface ApiFunctionCallItem {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

interface ApiFunctionCallsResponse {
  type: "function_calls";
  model: string;
  functionCalls: ApiFunctionCallItem[];
  modelContent: Content | null;
}

interface ApiTextResponse {
  type: "text";
  model: string;
  text: string;
  modelContent: Content | null;
}

interface ApiErrorResponse {
  error: string;
  detail?: string;
}

export interface RunChatTurnResult {
  assistantText: string;
  screeningCriteria?: ScreeningCriteria;
  screeningBadges?: CriteriaBadge[];
  screeningResults?: Stock[];
  totalMatched?: number;
  aiProposal?: AiProposalBundle;
  model: string;
}

const MAX_TOOL_LOOPS = 6;
const MAX_HISTORY_MESSAGES = 16;

function buildContentsFromHistory(
  history: ChatMessageRecord[],
  userText: string
): Content[] {
  const recent = history.slice(-MAX_HISTORY_MESSAGES);
  const contents: Content[] = recent.map((msg) => {
    let text = msg.content;
    if (msg.role === "assistant") {
      if (
        msg.screeningBadges &&
        msg.screeningBadges.length > 0 &&
        msg.screeningResults
      ) {
        const badgeText = msg.screeningBadges
          .map((b) => `${b.label}: ${b.value}`)
          .join(", ");
        const stockNames = msg.screeningResults
          .map((s) => `${s.code} ${s.name}`)
          .join(", ");
        text += `\n\n[参考: 直前に実行したscreen_stocks条件(${badgeText})の抽出銘柄: ${stockNames}]`;
      }
      if (msg.aiProposal && msg.aiProposal.proposals.length > 0) {
        const proposedNames = msg.aiProposal.proposals
          .map((p, idx) => `提案${idx + 1}: ${p.code} ${p.name}（${p.headline}）`)
          .join(", ");
        text += `\n\n[参考: 直前のAI個別提案「${msg.aiProposal.title}」の提案銘柄: ${proposedNames}]`;
      }
    }
    return {
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text }],
    };
  });

  contents.push({
    role: "user",
    parts: [{ text: userText }],
  });

  return contents;
}

async function postChatApi(payload: {
  contents: Content[];
  profile: UserProfile | null;
  watchlist: WatchlistContextItem[];
  mode: ChatMode;
  stockCount: number;
  stockSource: StockDataSource;
}): Promise<ApiFunctionCallsResponse | ApiTextResponse> {
  const apiKey = getStoredApiKey();
  if (!apiKey) {
    throw new Error(
      "Gemini APIキーが未設定です。画面右上の「APIキー設定」からご自身のキーを入力してください。"
    );
  }
  const model = getStoredModel();

  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-gemini-api-key": apiKey,
      "x-gemini-model": model,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as
    | ApiFunctionCallsResponse
    | ApiTextResponse
    | ApiErrorResponse;

  if (!res.ok) {
    const errorMsg =
      "error" in data && data.error
        ? data.error
        : `APIエラーが発生しました (${res.status})`;
    throw new Error(errorMsg);
  }

  return data as ApiFunctionCallsResponse | ApiTextResponse;
}

function describeToolStatus(functionCalls: ApiFunctionCallItem[]): string {
  const names = new Set(functionCalls.map((c) => c.name));
  if (names.has(PRESENT_PROPOSALS_TOOL_NAME)) {
    return "個別・詳細な銘柄提案カードを組み立て中…";
  }
  if (names.has(GET_UNIVERSE_SUMMARY_TOOL_NAME)) {
    return "銘柄データベース全体の構成と候補を分析中…";
  }
  if (names.has(LOOKUP_STOCKS_TOOL_NAME)) {
    return "指定銘柄の最新財務データと事業概要を取得中…";
  }
  if (names.has(SCREEN_STOCKS_TOOL_NAME)) {
    return "条件に合致する銘柄をブラウザDBから抽出中…";
  }
  return "ブラウザ内の銘柄データを参照中…";
}

/**
 * クライアント側で複数ツールの Function Calling（定量スクリーニング／銘柄検索／
 * DBカタログ取得／AI個別提案カード提示）を解決するチャット実行関数。
 */
export async function runChatTurn(params: {
  history: ChatMessageRecord[];
  userText: string;
  profile: UserProfile | null;
  watchlist?: WatchlistContextItem[];
  mode?: ChatMode;
  stockSource?: StockDataSource;
  onStatusChange?: (status: string) => void;
}): Promise<RunChatTurnResult> {
  const {
    history,
    userText,
    profile,
    watchlist = [],
    mode = "auto",
    stockSource = "local_fallback",
    onStatusChange,
  } = params;

  const contents = buildContentsFromHistory(history, userText);
  const allStocks = await getAllCachedStocks();

  let latestCriteria: ScreeningCriteria | undefined;
  let latestBadges: CriteriaBadge[] | undefined;
  let latestMatchedStocks: Stock[] | undefined;
  let latestTotalMatched: number | undefined;
  let latestAiProposal: AiProposalBundle | undefined;
  let latestModel = "";

  for (let attempt = 0; attempt <= MAX_TOOL_LOOPS; attempt++) {
    onStatusChange?.(
      attempt === 0
        ? mode === "proposal"
          ? "定性・定量の観点から提案の切り口を検討中…"
          : "銘柄ナビAIが考えています…"
        : latestAiProposal
          ? "提案銘柄の比較・バランス解説を作成中…"
          : "取得データをもとに分析・解説を作成中…"
    );

    const apiResponse = await postChatApi({
      contents,
      profile,
      watchlist,
      mode,
      stockCount: allStocks.length,
      stockSource,
    });
    latestModel = apiResponse.model;

    if (apiResponse.type === "text") {
      return {
        assistantText: apiResponse.text,
        screeningCriteria: latestCriteria,
        screeningBadges: latestBadges,
        screeningResults: latestMatchedStocks,
        totalMatched: latestTotalMatched,
        aiProposal: latestAiProposal,
        model: latestModel,
      };
    }

    const { functionCalls, modelContent } = apiResponse;
    onStatusChange?.(describeToolStatus(functionCalls));

    // Gemini 2.5/3/4 系の thoughtSignature 等を保持するため candidates[0].content をそのまま履歴へ積む
    const fallbackModelContent: Content = {
      role: "model",
      parts: functionCalls.map((call) => ({
        functionCall: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          args: call.args,
        },
      })),
    };
    contents.push(modelContent ?? fallbackModelContent);

    const responseParts: NonNullable<Content["parts"]> = [];

    for (const call of functionCalls) {
      let output: Record<string, unknown>;

      if (call.name === SCREEN_STOCKS_TOOL_NAME) {
        const criteria = normalizeCriteria(call.args);
        const result = executeScreening(allStocks, criteria);

        latestCriteria = result.criteria;
        latestBadges = result.badges;
        latestMatchedStocks = result.matchedStocks;
        latestTotalMatched = result.totalMatched;

        output = {
          appliedCriteria: result.criteria,
          totalDatasetCount: allStocks.length,
          totalMatchedCount: result.totalMatched,
          returnedCount: result.matchedStocks.length,
          stocks: result.matchedStocks.map(formatStockForToolOutput),
          note:
            result.totalMatched === 0
              ? "条件に合致する銘柄が0件でした。どの条件が厳しそうか解説し、緩和案やキーワード調整案をユーザーへ提案してください。"
              : "数値はすべて上記stocksの返却値のみを使用してください。定量スクリーニングのみの場合は各銘柄の強みとリスクを提示し、AI個別提案を行う場合はここから定性視点で厳選して present_stock_proposals を呼び出してください。",
        };
      } else if (call.name === LOOKUP_STOCKS_TOOL_NAME) {
        const lookupResult = executeLookupStocks(allStocks, call.args);
        output = {
          ...lookupResult,
          note: "数値はすべて上記stocksの返却値のみを使用してください。notFoundCodes に含まれる銘柄はDB未収録のため、数値を推測せず定性面の確認観点のみ扱ってください。",
        };
      } else if (call.name === GET_UNIVERSE_SUMMARY_TOOL_NAME) {
        const summary = executeUniverseSummary(allStocks, call.args);
        output = {
          ...summary,
          note:
            summary.catalogMode === "full_catalog"
              ? "全収録銘柄のコンパクトカタログです。定性的なビジネスモデル・ユーザー方針・ウォッチリストとの補完関係を踏まえて厳選し、present_stock_proposals で構造化提案してください。"
              : "業種別・市場別の内訳と、絞り込み後の上位候補です。別の業種やキーワードも確認したい場合は追加で get_stock_universe_summary や lookup_stocks を呼び出してください。",
        };
      } else if (call.name === PRESENT_PROPOSALS_TOOL_NAME) {
        const built = buildAiProposalBundle(allStocks, call.args);
        if (!built.bundle) {
          output = {
            status: "error",
            error: built.error ?? "提案カードの構築に失敗しました。",
          };
        } else {
          latestAiProposal = built.bundle;
          output = {
            status: "displayed",
            displayedCount: built.bundle.proposals.length,
            matchedCodesInDatabase: built.matchedCodes,
            missingCodesFromDatabase: built.missingCodes,
            hydratedMetrics: built.bundle.proposals.map((p) =>
              p.stock
                ? formatStockForToolOutput(p.stock)
                : { code: p.code, name: p.name, inDatabase: false }
            ),
            note: "提案カードをUIへ表示しました。続く本文ではカード内の箇条書きを繰り返さず、①提案銘柄同士の違い・役割比較、②ユーザーの投資方針やウォッチリスト全体とのバランス、③次に深掘りできる質問・切り口を簡潔にまとめてください。数値を引用する場合は必ず hydratedMetrics の実数値のみを使用してください。",
          };
        }
      } else {
        output = {
          status: "error",
          error: `未対応のツール呼び出しです: ${call.name}`,
        };
      }

      responseParts.push({
        functionResponse: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          response: { output },
        },
      });
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  return {
    assistantText: latestAiProposal
      ? "定性・定量の両面から候補銘柄を提案カードにまとめました。各カードの「深掘り」や「競合・別軸と比較」から、さらに詳しい分析へ進めます。"
      : "条件に合致する銘柄の抽出が完了しました。各銘柄の指標カードを確認のうえ、さらに詳しく知りたい点や条件調整があればお知らせください。",
    screeningCriteria: latestCriteria,
    screeningBadges: latestBadges,
    screeningResults: latestMatchedStocks,
    totalMatched: latestTotalMatched,
    aiProposal: latestAiProposal,
    model: latestModel,
  };
}
