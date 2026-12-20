"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bookmark, SlidersHorizontal } from "lucide-react";
import { getStoredApiKey } from "@/lib/apiKeyStorage";
import { runChatTurn } from "@/lib/chatClient";
import {
  addChatMessage,
  clearChatMessages,
  db,
  getOrCreateProfile,
  removeWatchlistItem,
  saveProfile,
  updateWatchlistReason,
  upsertWatchlistItem,
} from "@/lib/db";
import { syncStockCache, type StockSyncStatus } from "@/lib/stockSource";
import type { Stock } from "@/types/stock";
import {
  DEFAULT_PROFILE_ID,
  DEFAULT_SESSION_ID,
  type UserProfile,
  type WatchlistItem,
} from "@/types/user";
import { ApiKeyModal } from "./ApiKeyModal";
import { ChatPanel } from "./ChatPanel";
import { DriveSyncSection } from "./DriveSyncSection";
import { Header, type ActiveTab } from "./Header";
import { ProfilePanel } from "./ProfilePanel";
import { StockDataSourceSection } from "./StockDataSourceSection";
import { WatchlistPanel } from "./WatchlistPanel";

export function MeigaraNaviApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [desktopSideTab, setDesktopSideTab] = useState<"watchlist" | "profile">(
    "watchlist"
  );
  const [stockSyncStatus, setStockSyncStatus] = useState<StockSyncStatus | null>(
    null
  );
  const [stocksLoading, setStocksLoading] = useState(true);
  const [stocksSyncing, setStocksSyncing] = useState(false);
  const [stocksError, setStocksError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);

  const stockCount = stockSyncStatus?.count ?? 0;

  // IndexedDB からのリアクティブ購読
  const messages = useLiveQuery(
    () =>
      db.chats
        .where("sessionId")
        .equals(DEFAULT_SESSION_ID)
        .sortBy("createdAt"),
    [],
    []
  );

  const watchlistItems = useLiveQuery(
    () => db.watchlist.orderBy("updatedAt").reverse().toArray(),
    [],
    []
  );

  const profile = useLiveQuery(
    () => db.profile.get(DEFAULT_PROFILE_ID),
    [],
    undefined
  );

  const watchlistMap = useMemo(() => {
    const map = new Map<string, WatchlistItem>();
    for (const item of watchlistItems) {
      map.set(item.id, item);
    }
    return map;
  }, [watchlistItems]);

  // 初回アクセス時に Fin-core / ローカルサンプルから銘柄データを同期し、初期プロフィールを作成
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [loaded] = await Promise.all([
          syncStockCache({ force: false }),
          getOrCreateProfile(),
        ]);
        if (!active) return;
        setStockSyncStatus(loaded);
        setHasApiKey(Boolean(getStoredApiKey()));
        setStocksError(loaded.count === 0 ? loaded.error ?? null : null);
      } catch (err) {
        if (!active) return;
        setStocksError(
          err instanceof Error
            ? err.message
            : "銘柄データの読み込みに失敗しました。"
        );
      } finally {
        if (active) setStocksLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSyncStocks = useCallback(
    async (force: boolean): Promise<StockSyncStatus | null> => {
      if (stocksSyncing) return null;
      setStocksSyncing(true);
      try {
        const result = await syncStockCache({ force });
        setStockSyncStatus(result);
        setStocksError(result.count === 0 ? result.error ?? null : null);
        return result;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "銘柄データの同期に失敗しました。";
        setStocksError(message);
        return {
          source: stockSyncStatus?.source ?? "local_fallback",
          configured: stockSyncStatus?.configured ?? false,
          count: stockSyncStatus?.count ?? 0,
          version: stockSyncStatus?.version ?? null,
          dataDate: stockSyncStatus?.dataDate ?? null,
          syncedAt: stockSyncStatus?.syncedAt ?? null,
          fromCache: true,
          usedFallback: true,
          error: message,
        };
      } finally {
        setStocksSyncing(false);
      }
    },
    [stockSyncStatus, stocksSyncing]
  );

  const handleSend = useCallback(
    async (text: string) => {
      if (sending) return;
      if (!getStoredApiKey()) {
        setHasApiKey(false);
        setApiKeyModalOpen(true);
        return;
      }
      setSending(true);
      setChatError(null);
      setStatusText("送信しています…");
      setActiveTab("chat");

      try {
        const historySnapshot = [...messages];
        await addChatMessage({
          role: "user",
          content: text,
        });

        const result = await runChatTurn({
          history: historySnapshot,
          userText: text,
          profile: profile ?? null,
          onStatusChange: setStatusText,
        });

        await addChatMessage({
          role: "assistant",
          content: result.assistantText,
          screeningCriteria: result.screeningCriteria,
          screeningBadges: result.screeningBadges,
          screeningResults: result.screeningResults,
          totalMatched: result.totalMatched,
        });
      } catch (err) {
        setChatError(
          err instanceof Error
            ? err.message
            : "チャットの処理中にエラーが発生しました。"
        );
      } finally {
        setSending(false);
        setStatusText("");
      }
    },
    [messages, profile, sending]
  );

  const handleClearChat = useCallback(async () => {
    setChatError(null);
    await clearChatMessages(DEFAULT_SESSION_ID);
  }, []);

  const handleSaveWatchlist = useCallback(
    async (stock: Stock, reason: string) => {
      await upsertWatchlistItem(stock, reason);
    },
    []
  );

  const handleUpdateWatchlistReason = useCallback(
    async (id: string, reason: string) => {
      await updateWatchlistReason(id, reason);
    },
    []
  );

  const handleRemoveWatchlist = useCallback(async (id: string) => {
    await removeWatchlistItem(id);
  }, []);

  const handleSaveProfile = useCallback(
    async (updates: Omit<UserProfile, "id" | "updatedAt">) => {
      await saveProfile(updates);
    },
    []
  );

  const handleAskAboutStock = useCallback(
    (stock: Stock) => {
      void handleSend(
        `${stock.name}（${stock.code}）について、現在の指標から見える強みと、数値だけでは見えない懸念点・リスク、決算で確認すべきポイントを初心者向けに教えてください。`
      );
    },
    [handleSend]
  );

  const handleAskAboutWatchlistItem = useCallback(
    (item: WatchlistItem) => {
      void handleSend(
        `ウォッチリストに保存した ${item.stockName}（${item.stockCode}）の${
          item.reason ? `「${item.reason}」という視点も含めて、` : ""
        }確認すべきリスクや決算の注目ポイントを整理してください。`
      );
    },
    [handleSend]
  );

  const handleSelectMobileTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === "watchlist" || tab === "profile") {
      setDesktopSideTab(tab);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC]">
      <Header
        stockCount={stockCount}
        stockSource={stockSyncStatus?.source ?? "local_fallback"}
        stockDataDate={stockSyncStatus?.dataDate ?? null}
        watchlistCount={watchlistItems.length}
        activeTab={activeTab}
        onSelectTab={handleSelectMobileTab}
        stocksLoading={stocksLoading}
        stocksSyncing={stocksSyncing}
        onSyncStocks={() => void handleSyncStocks(true)}
        hasApiKey={hasApiKey}
        onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 py-3 sm:px-6 sm:py-4">
        {stocksError && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            銘柄データの初期化エラー: {stocksError}
          </div>
        )}

        <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:h-[calc(100dvh-96px)]">
          {/* 左メイン：チャットUI */}
          <div
            className={`${
              activeTab === "chat" ? "flex" : "hidden"
            } lg:flex min-h-0 flex-col`}
          >
            <ChatPanel
              messages={messages}
              watchlistMap={watchlistMap}
              loading={sending}
              statusText={statusText}
              errorText={chatError}
              onSend={handleSend}
              onClearChat={handleClearChat}
              onSaveWatchlist={handleSaveWatchlist}
              onRemoveWatchlist={handleRemoveWatchlist}
              onAskAboutStock={handleAskAboutStock}
              stocksReady={!stocksLoading && stockCount > 0}
              hasApiKey={hasApiKey}
              onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
            />
          </div>

          {/* 右サイドバー（デスクトップ）／タブパネル（モバイル） */}
          <aside
            className={`${
              activeTab !== "chat" ? "flex" : "hidden"
            } lg:flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm`}
          >
            {/* デスクトップ用サイドタブ */}
            <div className="hidden grid-cols-2 border-b border-slate-200 bg-slate-50/70 lg:grid">
              <button
                type="button"
                onClick={() => setDesktopSideTab("watchlist")}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  desktopSideTab === "watchlist"
                    ? "border-b-2 border-[#1E3A5F] bg-white text-[#1E3A5F]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>ウォッチリスト</span>
                {watchlistItems.length > 0 && (
                  <span className="rounded-full bg-[#0D9488]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0D9488] tabular-nums">
                    {watchlistItems.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setDesktopSideTab("profile")}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  desktopSideTab === "profile"
                    ? "border-b-2 border-[#1E3A5F] bg-white text-[#1E3A5F]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>投資方針設定</span>
              </button>
            </div>

            <div className="thin-scrollbar flex-1 overflow-y-auto bg-slate-50/40">
              {/* デスクトップでは desktopSideTab、モバイルでは activeTab で表示切替 */}
              <div
                className={`${
                  activeTab === "watchlist" ? "block" : "hidden"
                } ${desktopSideTab === "watchlist" ? "lg:block" : "lg:hidden"}`}
              >
                <WatchlistPanel
                  items={watchlistItems}
                  onUpdateReason={handleUpdateWatchlistReason}
                  onRemove={handleRemoveWatchlist}
                  onAskAboutWatchlistItem={handleAskAboutWatchlistItem}
                />
              </div>

              <div
                className={`${
                  activeTab === "profile" ? "block" : "hidden"
                } ${desktopSideTab === "profile" ? "lg:block" : "lg:hidden"}`}
              >
                <ProfilePanel
                  key={profile?.updatedAt ?? 0}
                  profile={profile ?? null}
                  onSaveProfile={handleSaveProfile}
                />
                <StockDataSourceSection
                  status={stockSyncStatus}
                  syncing={stocksSyncing}
                  onSync={handleSyncStocks}
                />
                <DriveSyncSection />
              </div>
            </div>
          </aside>
        </div>
      </main>

      <ApiKeyModal
        open={apiKeyModalOpen}
        onClose={() => setApiKeyModalOpen(false)}
        onChange={(nextHasKey) => {
          setHasApiKey(nextHasKey);
          if (nextHasKey) setChatError(null);
        }}
      />
    </div>
  );
}
