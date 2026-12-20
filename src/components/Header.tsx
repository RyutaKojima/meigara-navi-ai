"use client";

import {
  Bookmark,
  Compass,
  Database,
  KeyRound,
  MessageSquare,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import type { StockDataSource } from "@/types/finCore";

export type ActiveTab = "chat" | "watchlist" | "profile";

interface HeaderProps {
  stockCount: number;
  stockSource: StockDataSource;
  stockDataDate?: string | null;
  watchlistCount: number;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  stocksLoading: boolean;
  stocksSyncing: boolean;
  onSyncStocks: () => void;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
}

export function Header({
  stockCount,
  stockSource,
  stockDataDate,
  watchlistCount,
  activeTab,
  onSelectTab,
  stocksLoading,
  stocksSyncing,
  onSyncStocks,
  hasApiKey,
  onOpenApiKeyModal,
}: HeaderProps) {
  const isFinCore = stockSource === "fin-core";
  const sourceLabel = isFinCore ? "Fin-core連携中" : "ローカルサンプル";
  const statusTooltip = stockDataDate
    ? `${sourceLabel} / ${stockCount}銘柄（基準日: ${stockDataDate}）`
    : `${sourceLabel} / ${stockCount}銘柄`;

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
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums sm:inline-flex ${
              isFinCore
                ? "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]"
                : "border-slate-200 bg-slate-50 text-slate-600"
            }`}
            title={statusTooltip}
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
            <span>
              {stocksLoading
                ? "読込中..."
                : stocksSyncing
                  ? "同期中..."
                  : `${sourceLabel}・${stockCount}銘柄`}
            </span>
            <button
              type="button"
              onClick={onSyncStocks}
              disabled={stocksLoading || stocksSyncing}
              className="ml-0.5 rounded-full p-0.5 transition-colors hover:bg-black/5 disabled:opacity-40"
              title="最新データを手動同期（強制再取得）"
              aria-label="最新データを手動同期"
            >
              <RefreshCw
                className={`h-3 w-3 ${stocksSyncing ? "animate-spin" : ""}`}
              />
            </button>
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
