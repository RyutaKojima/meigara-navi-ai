"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Compass,
  Filter,
  KeyRound,
  Loader2,
  RotateCcw,
  SendHorizontal,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { StockDataSource } from "@/types/finCore";
import type { CriteriaBadge, Stock } from "@/types/stock";
import type {
  ChatMessageRecord,
  ChatMode,
  WatchlistItem,
} from "@/types/user";
import { MarkdownText } from "./MarkdownText";
import { AiProposalSection } from "./ProposalStockCard";
import { StockCard } from "./StockCard";

interface ChatPanelProps {
  messages: ChatMessageRecord[];
  watchlistMap: Map<string, WatchlistItem>;
  loading: boolean;
  statusText: string;
  errorText: string | null;
  chatMode: ChatMode;
  onChangeChatMode: (mode: ChatMode) => void;
  stockCount: number;
  stockSource: StockDataSource;
  onSend: (text: string, options?: { modeOverride?: ChatMode }) => Promise<void>;
  onClearChat: () => Promise<void>;
  onSaveWatchlist: (
    stock: Stock,
    reason: string,
    tags?: string[]
  ) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock: (stock: Stock) => void;
  onCompareStock: (stock: Stock) => void;
  stocksReady: boolean;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
}

const MODE_OPTIONS: Array<{ value: ChatMode; label: string; title: string }> = [
  {
    value: "auto",
    label: "おまかせ",
    title: "質問に応じてAI個別提案と定量フィルタを使い分けます",
  },
  {
    value: "proposal",
    label: "AI個別提案",
    title: "定性・事業モデル・方針との適合性を重視して詳細提案します",
  },
  {
    value: "screening",
    label: "定量フィルタ",
    title: "指標・数値条件の合意形成とスクリーニング抽出を中心に進めます",
  },
];

const PLACEHOLDER_BY_MODE: Record<ChatMode, string> = {
  auto: "例：価格決定力があり長期で持てる3社を提案して／配当3.5%以上で絞り込んで…",
  proposal:
    "例：私の方針に合うストック型ビジネスの銘柄を、強みとリスク付きで3社提案して…",
  screening: "例：潰れにくい高配当株を探したい／PER12倍以下・PBR1倍以下で抽出…",
};

const STARTER_PROMPTS: Array<{
  badge: string;
  badgeTone: "proposal" | "hybrid" | "screening";
  title: string;
  description: string;
  prompt: string;
  modeOverride?: ChatMode;
}> = [
  {
    badge: "AI個別提案",
    badgeTone: "proposal",
    title: "私の方針×ウォッチリストで3社提案",
    description: "定性の強み・役割分担・反論視点まで深掘り",
    prompt:
      "設定した投資方針と現在のウォッチリストを踏まえ、定量フィルタだけでは見えにくい定性面の強みや分散効果を意識して、確認価値のある個別銘柄を3社詳しく提案してください。",
    modeOverride: "proposal",
  },
  {
    badge: "定性テーマ",
    badgeTone: "proposal",
    title: "価格決定力・参入障壁のある企業",
    description: "ビジネスモデルやインフレ耐性から厳選",
    prompt:
      "数値条件だけでなく、インフレ下でも価格転嫁しやすい「価格決定力」や「参入障壁（Moat）」の強さという定性視点から、特徴が異なる銘柄を3社選んで詳しく解説してください。",
    modeOverride: "proposal",
  },
  {
    badge: "条件×厳選",
    badgeTone: "hybrid",
    title: "潰れにくい高配当株の条件相談＋厳選",
    description: "数値の目安を決め、さらに質で絞り込む",
    prompt:
      "潰れにくい高配当株を探したいです。初心者なので、どんな定量指標と数値条件で絞ればいいか提案してください。そのあとで事業モデルの質も見ながら候補を絞りたいです。",
  },
  {
    badge: "割安の質",
    badgeTone: "screening",
    title: "本物の割安株とバリュートラップ",
    description: "PER12倍以下・PBR1.2倍以下から見極める",
    prompt:
      "予想PERが12倍以下、実績PBRが1.2倍以下の割安候補を抽出し、単なる割安放置（バリュートラップ）なのか改善余地があるのか、定性視点と決算の確認ポイントを交えて分析してください。",
  },
];

interface ScreeningBadgesBlockProps {
  badges: CriteriaBadge[];
  results?: Stock[];
  totalMatched?: number;
  watchlistMap: Map<string, WatchlistItem>;
  onSaveWatchlist: (
    stock: Stock,
    reason: string,
    tags?: string[]
  ) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock: (stock: Stock) => void;
  defaultCollapsed?: boolean;
}

function ScreeningBadgesBlock({
  badges,
  results,
  totalMatched,
  watchlistMap,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
  defaultCollapsed = false,
}: ScreeningBadgesBlockProps) {
  const [showCards, setShowCards] = useState(!defaultCollapsed);
  const hasResults = Boolean(results && results.length > 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
          <Filter className="h-3.5 w-3.5" />
          <span>
            {defaultCollapsed
              ? "母集団抽出に使ったスクリーニング条件"
              : "実行したスクリーニング条件"}
          </span>
        </div>
        {typeof totalMatched === "number" && (
          <span className="text-[11px] font-medium text-slate-600 tabular-nums">
            該当 {totalMatched}件
            {results &&
              totalMatched > results.length &&
              `（上位 ${results.length}件を表示）`}
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {badges.map((badge, idx) => (
          <span
            key={`${badge.label}-${idx}`}
            className="inline-flex items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E] tabular-nums"
          >
            <span className="text-[#0D9488]/80">{badge.label}</span>
            <span className="font-semibold">{badge.value}</span>
          </span>
        ))}
      </div>

      {hasResults && defaultCollapsed && (
        <button
          type="button"
          onClick={() => setShowCards((prev) => !prev)}
          className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <span>
            {showCards
              ? "母集団の該当銘柄カードを閉じる"
              : `母集団のスクリーニング該当銘柄を表示（${results!.length}件）`}
          </span>
          {showCards ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      )}

      {hasResults && showCards && (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {results!.map((stock) => (
            <StockCard
              key={stock.code}
              stock={stock}
              savedItem={watchlistMap.get(`stock-${stock.code}`)}
              onSaveWatchlist={onSaveWatchlist}
              onRemoveWatchlist={onRemoveWatchlist}
              onAskAboutStock={onAskAboutStock}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatPanel({
  messages,
  watchlistMap,
  loading,
  statusText,
  errorText,
  chatMode,
  onChangeChatMode,
  stockCount,
  stockSource,
  onSend,
  onClearChat,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
  onCompareStock,
  stocksReady,
  hasApiKey,
  onOpenApiKeyModal,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, loading]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!hasApiKey) {
      onOpenApiKeyModal();
      return;
    }
    const trimmed = input.trim();
    if (!trimmed || loading || !stocksReady) return;
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await onSend(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // 日本語IME変換確定のEnterでは送信しない
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  const datasetDescription =
    stockSource === "fin-core"
      ? `Fin-core連携の財務データ（${stockCount}銘柄）`
      : stockCount > 0
        ? `ブラウザ内の財務データ（${stockCount}銘柄サンプル）`
        : "ブラウザ内の財務データ";

  return (
    <section className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* チャット上部バー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Sparkles className="h-4 w-4 text-[#0D9488]" />
            <span>AIスクリーニング・個別提案</span>
          </div>

          <div
            role="group"
            aria-label="対話モード切り替え"
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
          >
            {MODE_OPTIONS.map((option) => {
              const active = chatMode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  title={option.title}
                  onClick={() => onChangeChatMode(option.value)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? option.value === "proposal"
                        ? "bg-[#0D9488] text-white"
                        : "bg-[#1E3A5F] text-white"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => void onClearChat()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>会話をリセット</span>
          </button>
        )}
      </div>

      {/* メッセージ一覧エリア */}
      <div className="thin-scrollbar flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
              <Compass className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-lg font-bold text-slate-900">
              定量フィルタも、AIの個別提案も。
            </h2>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-slate-600">
              {datasetDescription}
              をもとに正確な数値で絞り込めるだけでなく、事業モデル・競争優位性・反論視点・ウォッチリストとの補完関係まで踏まえたAIならではの個別・詳細な銘柄提案も行います。
            </p>

            <div className="mt-6 grid w-full gap-2.5 text-left sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  disabled={loading || !stocksReady}
                  onClick={() => {
                    if (!hasApiKey) {
                      onOpenApiKeyModal();
                      return;
                    }
                    void onSend(
                      item.prompt,
                      item.modeOverride
                        ? { modeOverride: item.modeOverride }
                        : undefined
                    );
                  }}
                  className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-all hover:border-[#1E3A5F]/40 hover:bg-white hover:shadow-sm disabled:opacity-50"
                >
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.badgeTone === "proposal"
                        ? "bg-[#F0FDFA] text-[#0F766E] border border-[#0D9488]/25"
                        : item.badgeTone === "hybrid"
                          ? "bg-[#1E3A5F]/10 text-[#1E3A5F]"
                          : "bg-slate-200/70 text-slate-700"
                    }`}
                  >
                    {item.badge}
                  </span>
                  <div className="mt-1.5 text-sm font-semibold text-slate-800 group-hover:text-[#1E3A5F]">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {item.description}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-6 inline-flex items-start gap-2 rounded-lg border border-amber-200/80 bg-[#FFFBEB] px-3 py-2 text-left text-[11px] leading-relaxed text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                銘柄ナビAIは投資助言を行わず、情報整理・定性×定量の分析観点・確認すべきリスクの提示による学習サポートのみを提供します。
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const hasProposal = Boolean(
                msg.aiProposal && msg.aiProposal.proposals.length > 0
              );
              const hasScreening = Boolean(
                msg.screeningBadges && msg.screeningBadges.length > 0
              );

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`w-full ${
                      isUser ? "max-w-[85%] sm:max-w-[75%]" : "max-w-full"
                    }`}
                  >
                    {isUser ? (
                      <div className="ml-auto rounded-2xl rounded-tr-sm bg-[#1E3A5F] px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* スクリーニング条件バッジと結果カード（AI提案と併用時は母集団として折りたたみ） */}
                        {hasScreening && (
                          <ScreeningBadgesBlock
                            badges={msg.screeningBadges!}
                            results={msg.screeningResults}
                            totalMatched={msg.totalMatched}
                            watchlistMap={watchlistMap}
                            onSaveWatchlist={onSaveWatchlist}
                            onRemoveWatchlist={onRemoveWatchlist}
                            onAskAboutStock={onAskAboutStock}
                            defaultCollapsed={hasProposal}
                          />
                        )}

                        {/* AI個別・詳細銘柄提案カード */}
                        {hasProposal && (
                          <AiProposalSection
                            bundle={msg.aiProposal!}
                            watchlistMap={watchlistMap}
                            onSaveWatchlist={onSaveWatchlist}
                            onRemoveWatchlist={onRemoveWatchlist}
                            onAskAboutStock={onAskAboutStock}
                            onCompareStock={onCompareStock}
                          />
                        )}

                        <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#1E3A5F]">
                            <Compass className="h-3.5 w-3.5" />
                            <span>銘柄ナビAI</span>
                          </div>
                          <MarkdownText content={msg.content} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-[#0D9488]" />
                <span>{statusText || "考えています…"}</span>
              </div>
            )}

            {errorText && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorText}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* 入力フォーム */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-t border-slate-200 bg-white px-3 py-3 sm:px-4"
      >
        {!hasApiKey && (
          <div className="mx-auto mb-2.5 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E]">
            <div className="flex min-w-0 items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0" />
              <span className="leading-snug">
                チャットを利用するには、画面右上の「APIキー設定」からご自身の
                Gemini API キーを設定してください。
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="shrink-0 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#162C49]"
            >
              APIキーを設定する
            </button>
          </div>
        )}

        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={loading || !stocksReady}
            placeholder={PLACEHOLDER_BY_MODE[chatMode]}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim() || !stocksReady}
            aria-label="送信"
            className="inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <SendHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">送信</span>
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[10px] text-slate-400">
          Enterで送信 / Shift+Enterで改行・投資判断は必ずご自身でご確認ください
        </p>
      </form>
    </section>
  );
}
