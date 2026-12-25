import { NextResponse } from "next/server";
import { GoogleGenAI, type Content } from "@google/genai";
import { buildSystemPrompt } from "@/lib/systemPrompt";
import { ALL_STOCK_TOOLS } from "@/lib/tools";
import type { StockDataSource } from "@/types/finCore";
import type {
  ChatMode,
  UserProfile,
  WatchlistContextItem,
} from "@/types/user";

const DEFAULT_MODEL = "gemini-2.5-flash";

interface ChatApiRequestBody {
  contents?: Content[];
  profile?: UserProfile | null;
  watchlist?: WatchlistContextItem[];
  mode?: ChatMode;
  stockCount?: number;
  stockSource?: StockDataSource;
}

function normalizeMode(raw: unknown): ChatMode {
  if (raw === "proposal" || raw === "screening" || raw === "auto") {
    return raw;
  }
  return "auto";
}

function normalizeStockSource(raw: unknown): StockDataSource {
  return raw === "fin-core" ? "fin-core" : "local_fallback";
}

function normalizeWatchlist(raw: unknown): WatchlistContextItem[] {
  if (!Array.isArray(raw)) return [];
  const items: WatchlistContextItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Partial<WatchlistContextItem>;
    if (typeof item.stockCode !== "string" || typeof item.stockName !== "string") {
      continue;
    }
    items.push({
      stockCode: item.stockCode.trim(),
      stockName: item.stockName.trim(),
      sector: typeof item.sector === "string" ? item.sector.trim() : "",
      reason: typeof item.reason === "string" ? item.reason.trim() : "",
    });
    if (items.length >= 20) break;
  }
  return items;
}

export async function POST(request: Request) {
  const apiKey = request.headers.get("x-gemini-api-key")?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Gemini APIキーが設定されていません。画面右上の「APIキー設定」からご自身の Gemini API キーを入力してください。",
      },
      { status: 401 }
    );
  }

  let body: ChatApiRequestBody;
  try {
    body = (await request.json()) as ChatApiRequestBody;
  } catch {
    return NextResponse.json(
      { error: "リクエスト形式（JSON）が正しくありません。" },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.contents) || body.contents.length === 0) {
    return NextResponse.json(
      { error: "会話履歴（contents）が空です。" },
      { status: 400 }
    );
  }

  const rawModel =
    request.headers.get("x-gemini-model")?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_MODEL;
  const model = rawModel.replace(/^models\//, "") || DEFAULT_MODEL;
  const isGemini4ThinkingModel = model.startsWith("gemini-4-");

  const systemInstruction = buildSystemPrompt({
    profile: body.profile ?? null,
    watchlist: normalizeWatchlist(body.watchlist),
    mode: normalizeMode(body.mode),
    stockCount:
      typeof body.stockCount === "number" && Number.isFinite(body.stockCount)
        ? body.stockCount
        : undefined,
    stockSource: normalizeStockSource(body.stockSource),
  });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: body.contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: ALL_STOCK_TOOLS }],
        ...(isGemini4ThinkingModel ? {} : { temperature: 0.4 }),
      },
    });

    const candidateContent = response.candidates?.[0]?.content ?? null;
    const functionCalls = response.functionCalls;

    if (functionCalls && functionCalls.length > 0) {
      return NextResponse.json({
        type: "function_calls",
        model,
        functionCalls: functionCalls.map((call) => ({
          id: call.id,
          name: call.name ?? "",
          args: (call.args as Record<string, unknown> | undefined) ?? {},
        })),
        modelContent: candidateContent,
      });
    }

    const text =
      response.text?.trim() ||
      "回答テキストを生成できませんでした。条件や質問表現を変えてもう一度お試しください。";

    return NextResponse.json({
      type: "text",
      model,
      text,
      modelContent: candidateContent,
    });
  } catch (err) {
    console.error("[/api/chat] Gemini API error:", err);
    const message =
      err instanceof Error ? err.message : "不明なエラーが発生しました。";
    return NextResponse.json(
      {
        error: `AI応答の取得中にエラーが発生しました（モデル: ${model}）。しばらく置いてから再度お試しください。`,
        detail: process.env.NODE_ENV === "development" ? message : undefined,
      },
      { status: 502 }
    );
  }
}
