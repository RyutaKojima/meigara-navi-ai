"use client";

import type { Content } from "@google/genai";
import { getStoredApiKey, getStoredModel } from "./apiKeyStorage";
import { getAllCachedStocks } from "./db";
import { executeScreening, normalizeCriteria } from "./screener";
import type { CriteriaBadge, ScreeningCriteria, Stock } from "@/types/stock";
import type { ChatMessageRecord, UserProfile } from "@/types/user";

const SCREEN_STOCKS_TOOL_NAME = "screen_stocks";

interface ApiFunctionCallResponse {
  type: "function_call";
  model: string;
  functionCall: {
    id?: string;
    name: string;
    args: Record<string, unknown>;
  };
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
  model: string;
}

const MAX_TOOL_LOOPS = 2;
const MAX_HISTORY_MESSAGES = 16;

function buildContentsFromHistory(
  history: ChatMessageRecord[],
  userText: string
): Content[] {
  const recent = history.slice(-MAX_HISTORY_MESSAGES);
  const contents: Content[] = recent.map((msg) => {
    let text = msg.content;
    if (
      msg.role === "assistant" &&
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

async function postChatApi(
  contents: Content[],
  profile: UserProfile | null
): Promise<ApiFunctionCallResponse | ApiTextResponse> {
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
    body: JSON.stringify({ contents, profile }),
  });

  const data = (await res.json()) as
    | ApiFunctionCallResponse
    | ApiTextResponse
    | ApiErrorResponse;

  if (!res.ok) {
    const errorMsg =
      "error" in data && data.error
        ? data.error
        : `APIエラーが発生しました (${res.status})`;
    throw new Error(errorMsg);
  }

  return data as ApiFunctionCallResponse | ApiTextResponse;
}

/**
 * クライアント側で Function Calling (screen_stocks) を解決するチャット実行関数。
 * 1. /api/chat へ会話履歴とツール定義リクエストを送信
 * 2. screen_stocks の functionCall が返れば、IndexedDB 内の全銘柄に executeScreening を実行
 * 3. 抽出結果を functionResponse として再度 /api/chat へ送信し、解説・リスク評価を取得
 */
export async function runChatTurn(params: {
  history: ChatMessageRecord[];
  userText: string;
  profile: UserProfile | null;
  onStatusChange?: (status: string) => void;
}): Promise<RunChatTurnResult> {
  const { history, userText, profile, onStatusChange } = params;
  const contents = buildContentsFromHistory(history, userText);

  let latestCriteria: ScreeningCriteria | undefined;
  let latestBadges: CriteriaBadge[] | undefined;
  let latestMatchedStocks: Stock[] | undefined;
  let latestTotalMatched: number | undefined;
  let latestModel = "";

  for (let attempt = 0; attempt <= MAX_TOOL_LOOPS; attempt++) {
    onStatusChange?.(
      attempt === 0
        ? "銘柄ナビAIが考えています…"
        : "抽出データをもとに解説とリスク評価を作成中…"
    );

    const apiResponse = await postChatApi(contents, profile);
    latestModel = apiResponse.model;

    if (apiResponse.type === "text") {
      return {
        assistantText: apiResponse.text,
        screeningCriteria: latestCriteria,
        screeningBadges: latestBadges,
        screeningResults: latestMatchedStocks,
        totalMatched: latestTotalMatched,
        model: latestModel,
      };
    }

    const { functionCall, modelContent } = apiResponse;
    if (functionCall.name !== SCREEN_STOCKS_TOOL_NAME) {
      throw new Error(`未対応のツール呼び出しを受信しました: ${functionCall.name}`);
    }

    onStatusChange?.("条件に合致する銘柄をブラウザDBから抽出中…");

    const allStocks = await getAllCachedStocks();
    const criteria = normalizeCriteria(functionCall.args);
    const result = executeScreening(allStocks, criteria);

    latestCriteria = result.criteria;
    latestBadges = result.badges;
    latestMatchedStocks = result.matchedStocks;
    latestTotalMatched = result.totalMatched;

    // Gemini 2.5/3/4 系の thoughtSignature 等を保持するため candidates[0].content をそのまま履歴へ積む
    const fallbackModelContent: Content = {
      role: "model",
      parts: [
        {
          functionCall: {
            id: functionCall.id,
            name: functionCall.name,
            args: functionCall.args,
          },
        },
      ],
    };
    contents.push(modelContent ?? fallbackModelContent);

    contents.push({
      role: "user",
      parts: [
        {
          functionResponse: {
            ...(functionCall.id ? { id: functionCall.id } : {}),
            name: functionCall.name,
            response: {
              output: {
                appliedCriteria: result.criteria,
                totalDatasetCount: allStocks.length,
                totalMatchedCount: result.totalMatched,
                returnedCount: result.matchedStocks.length,
                stocks: result.matchedStocks.map((s) => ({
                  code: s.code,
                  name: s.name,
                  sector: s.sector,
                  market: s.market,
                  priceYen: s.price,
                  per: s.per,
                  pbr: s.pbr,
                  dividendYieldPercent: s.dividendYield,
                  roePercent: s.roe,
                  equityRatioPercent: s.equityRatio,
                  revenueGrowthPercent: s.revenueGrowth,
                  marketCapHundredMillionYen: s.marketCap,
                  businessSummary: s.description,
                })),
                note:
                  result.totalMatched === 0
                    ? "条件に合致する銘柄が0件でした。どの条件が厳しそうか解説し、緩和案をユーザーへ提案してください。"
                    : "数値はすべて上記stocksの返却値のみを使用してください。各銘柄について強みとセットで懸念点・リスク（反論視点）を必ず提示してください。",
              },
            },
          },
        },
      ],
    });
  }

  return {
    assistantText:
      "条件に合致する銘柄の抽出が完了しました。各銘柄の指標カードを確認のうえ、さらに詳しく知りたい点や条件調整があればお知らせください。",
    screeningCriteria: latestCriteria,
    screeningBadges: latestBadges,
    screeningResults: latestMatchedStocks,
    totalMatched: latestTotalMatched,
    model: latestModel,
  };
}
