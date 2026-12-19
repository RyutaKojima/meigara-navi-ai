"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import {
  backupToGoogleDrive,
  connectGoogleDrive,
  disconnectGoogleDrive,
  DriveAuthExpiredError,
  getDriveSyncState,
  isGoogleDriveConfigured,
  restoreFromGoogleDrive,
  type DriveSyncState,
} from "@/lib/driveSync";

type BusyAction = "connect" | "backup" | "restore" | "disconnect" | null;

const TOKEN_EXPIRY_BUFFER_MS = 60_000;

function formatDateTime(timestamp: number | null): string {
  if (!timestamp) return "未同期";
  try {
    const d = new Date(timestamp);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
  } catch {
    return "未同期";
  }
}

export function DriveSyncSection() {
  const [syncState, setSyncState] = useState<DriveSyncState>(() => {
    const configured = isGoogleDriveConfigured();
    return {
      configured,
      state: configured ? "disconnected" : "unconfigured",
      expiresAt: null,
      lastSyncedAt: null,
      message: "",
    };
  });
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // SSR とハイドレーションの差異を避けつつ、クライアント保存状態を反映する
  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setSyncState(getDriveSyncState());
    })();
    return () => {
      active = false;
    };
  }, []);

  // アクセストークンの有効期限切れタイミングで自動的に expired 状態へ遷移させる
  useEffect(() => {
    if (syncState.state !== "connected" || !syncState.expiresAt) return;
    const delay = syncState.expiresAt - TOKEN_EXPIRY_BUFFER_MS - Date.now();
    if (delay <= 0) {
      const immediateTimer = window.setTimeout(() => {
        setSyncState(getDriveSyncState());
      }, 0);
      return () => window.clearTimeout(immediateTimer);
    }

    const timer = window.setTimeout(() => {
      setSyncState(getDriveSyncState());
    }, delay);
    return () => window.clearTimeout(timer);
  }, [syncState.expiresAt, syncState.state]);

  const handleConnect = async (prompt?: "" | "consent" | "select_account") => {
    setBusyAction("connect");
    setFeedback(null);
    try {
      const next = await connectGoogleDrive({ prompt });
      setSyncState(next);
      setFeedback({
        type: "success",
        text: "Google Drive（appDataFolder）に接続しました。",
      });
    } catch (err) {
      setSyncState(getDriveSyncState());
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Google Drive への接続に失敗しました。",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackup = async () => {
    setBusyAction("backup");
    setFeedback(null);
    try {
      const result = await backupToGoogleDrive();
      setSyncState(getDriveSyncState());

      const remoteCount =
        result.mergedFromRemote.mergedProfiles +
        result.mergedFromRemote.mergedWatchlist +
        result.mergedFromRemote.mergedChats;

      const summary = `プロフィール${
        result.hasProfile ? "あり" : "なし"
      } / ウォッチリスト${result.watchlistCount}件 / チャット${
        result.chatsCount
      }件を保存しました。`;
      setFeedback({
        type: "success",
        text:
          remoteCount > 0
            ? `他端末の新しいデータ${remoteCount}件をマージした上で、${summary}`
            : summary,
      });
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setSyncState(getDriveSyncState());
        setFeedback({
          type: "error",
          text: err.message,
        });
      } else {
        setFeedback({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "手動バックアップに失敗しました。",
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    setBusyAction("restore");
    setFeedback(null);
    try {
      const result = await restoreFromGoogleDrive();
      setSyncState(getDriveSyncState());

      if (!result.hasRemoteData) {
        setFeedback({
          type: "success",
          text: "Google Drive 上にまだバックアップファイルが見つかりませんでした。",
        });
        return;
      }

      const totalMerged =
        result.mergedProfiles + result.mergedWatchlist + result.mergedChats;
      if (totalMerged === 0) {
        setFeedback({
          type: "success",
          text: "ローカルのデータはすでに最新です（更新はありません）。",
        });
      } else {
        setFeedback({
          type: "success",
          text: `復元完了：プロフィール${result.mergedProfiles}件 / ウォッチリスト${result.mergedWatchlist}件 / チャット${result.mergedChats}件を更新しました。`,
        });
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setSyncState(getDriveSyncState());
        setFeedback({
          type: "error",
          text: err.message,
        });
      } else {
        setFeedback({
          type: "error",
          text:
            err instanceof Error ? err.message : "手動復元に失敗しました。",
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setBusyAction("disconnect");
    setFeedback(null);
    try {
      const next = await disconnectGoogleDrive();
      setSyncState(next);
      setFeedback({
        type: "success",
        text: "Google Drive との接続を解除しました。ブラウザ内のデータはそのまま残ります。",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "接続解除中にエラーが発生しました。",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const isBusy = busyAction !== null;

  const badge = (() => {
    switch (syncState.state) {
      case "connected":
        return {
          label: "接続中",
          className: "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]",
          icon: <Cloud className="h-3 w-3" />,
        };
      case "expired":
        return {
          label: "期限切れ",
          className: "border-amber-300 bg-[#FFFBEB] text-[#92400E]",
          icon: <AlertTriangle className="h-3 w-3" />,
        };
      case "unconfigured":
        return {
          label: "未設定",
          className: "border-slate-200 bg-slate-100 text-slate-500",
          icon: <CloudOff className="h-3 w-3" />,
        };
      default:
        return {
          label: "未接続",
          className: "border-slate-200 bg-slate-100 text-slate-600",
          icon: <CloudOff className="h-3 w-3" />,
        };
    }
  })();

  return (
    <section className="border-t border-slate-200 p-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Cloud className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
            <h3 className="truncate text-xs font-bold text-slate-900">
              Google Drive 同期（オプトイン）
            </h3>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
          >
            {badge.icon}
            <span>{badge.label}</span>
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-600">
          アプリ専用領域（
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
            appDataFolder
          </code>
          ）に{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
            profile.json
          </code>
          ・
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
            watchlist.json
          </code>
          ・
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
            chats.json
          </code>{" "}
          を分割保存し、
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">
            updatedAt
          </code>{" "}
          が新しいレコードを優先してマージします。銘柄キャッシュと Gemini
          APIキーは同期対象外です。
        </p>

        <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]">
          <span className="font-medium text-slate-500">最終同期日時</span>
          <span className="font-semibold text-slate-800 tabular-nums">
            {formatDateTime(syncState.lastSyncedAt)}
          </span>
        </div>

        {syncState.state === "unconfigured" && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
            <p>
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-slate-700">
                .env.local
              </code>{" "}
              に{" "}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-slate-700">
                NEXT_PUBLIC_GOOGLE_CLIENT_ID
              </code>{" "}
              を設定すると有効化できます（未設定・オフラインでも既存機能はすべて利用可能です）。
            </p>
          </div>
        )}

        {syncState.state === "disconnected" && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConnect()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:opacity-50"
          >
            {busyAction === "connect" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Cloud className="h-4 w-4" />
            )}
            <span>
              {busyAction === "connect"
                ? "Google 認証中..."
                : "Google Drive に接続"}
            </span>
          </button>
        )}

        {syncState.state === "expired" && (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-[#FFFBEB] px-3 py-2.5 text-[11px] leading-relaxed text-[#92400E]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Google
                のアクセストークンの有効期限が切れました。同期を続けるには再度認可してください（ブラウザ内のデータは保持されています）。
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConnect("consent")}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:opacity-50"
              >
                {busyAction === "connect" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>再認可して再接続</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>解除</span>
              </button>
            </div>
          </div>
        )}

        {syncState.state === "connected" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleBackup()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:opacity-50"
              >
                {busyAction === "backup" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                <span>手動バックアップ</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRestore()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0D9488]/40 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70 disabled:opacity-50"
              >
                {busyAction === "restore" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="h-3.5 w-3.5" />
                )}
                <span>手動復元</span>
              </button>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleDisconnect()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {busyAction === "disconnect" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Unlink className="h-3.5 w-3.5" />
              )}
              <span>接続を解除</span>
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${
              feedback.type === "success"
                ? "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {feedback.type === "success" ? (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-[#0D9488]" />
          <span>
            必要権限はアプリ専用領域（drive.appdata）のみ。サーバー側DBやセッションは使用せず、未接続でもオフラインで動作します。
          </span>
        </div>
      </div>
    </section>
  );
}
