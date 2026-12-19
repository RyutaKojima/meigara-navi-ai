"use client";

import {
  Bookmark,
  Compass,
  Database,
  KeyRound,
  MessageSquare,
  SlidersHorizontal,
} from "lucide-react";

export type ActiveTab = "chat" | "watchlist" | "profile";

interface HeaderProps {
  stockCount: number;
  watchlistCount: number;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  stocksLoading: boolean;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
}

export function Header({
  stockCount,
  watchlistCount,
  activeTab,
  onSelectTab,
  stocksLoading,
  hasApiKey,
  onOpenApiKeyModal,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E3A5F] text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              銘柄ナビAI
            </h1>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block">
              対話で投資軸を整理する日本株スクリーニング・ナビ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums sm:inline-flex"
            title="ブラウザ内IndexedDBにキャッシュされたサンプル銘柄数"
          >
            <Database className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>
              {stocksLoading ? "読込中..." : `${stockCount}銘柄キャッシュ`}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
              hasApiKey
                ? "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/70"
                : "border-amber-300 bg-[#FFFBEB] text-[#92400E] hover:bg-amber-100/80"
            }`}
            title="Gemini APIキーの設定（ブラウザ localStorage に保存）"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span>{hasApiKey ? "APIキー設定済" : "APIキー未設定"}</span>
          </button>
        </div>
      </div>

      {/* モバイル用タブ切り替え */}
      <nav
        aria-label="メインナビゲーション"
        className="grid grid-cols-3 border-t border-slate-100 bg-white lg:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectTab("chat")}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "chat"
              ? "border-b-2 border-[#1E3A5F] text-[#1E3A5F]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>チャット</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab("watchlist")}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "watchlist"
              ? "border-b-2 border-[#1E3A5F] text-[#1E3A5F]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Bookmark className="h-4 w-4" />
          <span>ウォッチ</span>
          {watchlistCount > 0 && (
            <span className="rounded-full bg-[#0D9488]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0D9488] tabular-nums">
              {watchlistCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onSelectTab("profile")}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "profile"
              ? "border-b-2 border-[#1E3A5F] text-[#1E3A5F]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>投資方針</span>
        </button>
      </nav>
    </header>
  );
}
