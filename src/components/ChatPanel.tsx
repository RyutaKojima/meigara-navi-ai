"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Compass,
  Filter,
  KeyRound,
  Loader2,
  RotateCcw,
  SendHorizontal,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { Stock } from "@/types/stock";
import type { ChatMessageRecord, WatchlistItem } from "@/types/user";
import { MarkdownText } from "./MarkdownText";
import { StockCard } from "./StockCard";

interface ChatPanelProps {
  messages: ChatMessageRecord[];
  watchlistMap: Map<string, WatchlistItem>;
  loading: boolean;
  statusText: string;
  errorText: string | null;
  onSend: (text: string) => Promise<void>;
  onClearChat: () => Promise<void>;
  onSaveWatchlist: (stock: Stock, reason: string) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock: (stock: Stock) => void;
  stocksReady: boolean;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
}

const STARTER_PROMPTS = [
  {
    title: "潰れにくい高配当株を探したい",
    description: "まずは条件の作り方から相談する",
    prompt:
      "潰れにくい高配当株を探したいです。初心者なので、どんな指標と数値条件で絞ればいいか提案してください。",
  },
  {
    title: "配当3.5%以上 × 自己資本50%以上",
    description: "具体的な数値条件で今すぐ検索",
    prompt:
      "予想配当利回り3.5%以上、自己資本比率50%以上の銘柄を検索して、強みとリスクを教えてください。",
  },
  {
    title: "割安（低PER・低PBR）な銘柄は？",
    description: "PER 12倍以下・PBR 1.2倍以下で抽出",
    prompt:
      "予想PERが12倍以下、実績PBRが1.2倍以下の割安候補を検索して、バリュートラップの注意点も教えてください。",
  },
  {
    title: "PER・PBR・ROEをやさしく教えて",
    description: "専門用語の基本を学ぶ",
    prompt:
      "PER、PBR、ROE、自己資本比率の違いを、投資初心者でもわかるように身近な例えで教えてください。",
  },
];

export function ChatPanel({
  messages,
  watchlistMap,
  loading,
  statusText,
  errorText,
  onSend,
  onClearChat,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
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

  return (
    <section className="flex h-full min-h-[540px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* チャット上部バー */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Sparkles className="h-4 w-4 text-[#0D9488]" />
          <span>AIスクリーニング対話</span>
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
              どんな軸で日本株を探しますか？
            </h2>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-slate-600">
              専門知識がなくても大丈夫です。AIと会話しながら条件を整理し、ブラウザ内の財務データ（40銘柄サンプル）から正確に絞り込めます。
            </p>

            <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2 text-left">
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
                    void onSend(item.prompt);
                  }}
                  className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-all hover:border-[#1E3A5F]/40 hover:bg-white hover:shadow-sm disabled:opacity-50"
                >
                  <div className="text-sm font-semibold text-slate-800 group-hover:text-[#1E3A5F]">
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
                収録データはMVP検証用の代表的な日本株サンプルです。銘柄ナビAIは投資助言を行わず、情報整理と指標の学習サポートのみを提供します。
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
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
                        {/* スクリーニング条件バッジと結果カード */}
                        {msg.screeningBadges && msg.screeningBadges.length > 0 && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
                                <Filter className="h-3.5 w-3.5" />
                                <span>実行したスクリーニング条件</span>
                              </div>
                              {typeof msg.totalMatched === "number" && (
                                <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                                  該当 {msg.totalMatched}件
                                  {msg.screeningResults &&
                                    msg.totalMatched > msg.screeningResults.length &&
                                    `（上位 ${msg.screeningResults.length}件を表示）`}
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {msg.screeningBadges.map((badge, idx) => (
                                <span
                                  key={`${badge.label}-${idx}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E] tabular-nums"
                                >
                                  <span className="text-[#0D9488]/80">
                                    {badge.label}
                                  </span>
                                  <span className="font-semibold">
                                    {badge.value}
                                  </span>
                                </span>
                              ))}
                            </div>

                            {msg.screeningResults &&
                              msg.screeningResults.length > 0 && (
                                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                                  {msg.screeningResults.map((stock) => (
                                    <StockCard
                                      key={stock.code}
                                      stock={stock}
                                      savedItem={watchlistMap.get(
                                        `stock-${stock.code}`
                                      )}
                                      onSaveWatchlist={onSaveWatchlist}
                                      onRemoveWatchlist={onRemoveWatchlist}
                                      onAskAboutStock={onAskAboutStock}
                                    />
                                  ))}
                                </div>
                              )}
                          </div>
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
            <div className="flex items-center gap-2 min-w-0">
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
            placeholder="例：潰れにくい高配当株を探したい／配当3.5%以上で絞り込んで…"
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
