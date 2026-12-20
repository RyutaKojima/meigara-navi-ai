"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Database,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { StockSyncStatus } from "@/lib/stockSource";

interface StockDataSourceSectionProps {
  status: StockSyncStatus | null;
  syncing: boolean;
  onSync: (force: boolean) => Promise<StockSyncStatus | null>;
}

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

export function StockDataSourceSection({
  status,
  syncing,
  onSync,
}: StockDataSourceSectionProps) {
  const [forceSync, setForceSync] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const handleManualSync = async () => {
    setFeedback(null);
    const result = await onSync(forceSync);
    if (!result) return;

    if (result.error) {
      setFeedback({
        type: "error",
        text: result.notice ? `${result.error} ${result.notice}` : result.error,
      });
      return;
    }

    if (result.usedFallback) {
      setFeedback({
        type: "warning",
        text:
          result.notice ??
          "フォールバックデータを利用しています。しばらくしてから再試行してください。",
      });
      return;
    }

    setFeedback({
      type: "success",
      text:
        result.notice ??
        (result.fromCache
          ? "キャッシュは最新です（再取得はスキップしました）。"
          : `${result.count} 銘柄を同期しました。`),
    });
  };

  const isFinCore = status?.source === "fin-core";
  const sourceLabel = isFinCore ? "Fin-core連携中" : "ローカルサンプル";
  const referenceDate = status?.dataDate
    ? status.dataDate
    : formatDateTime(status?.syncedAt ?? null);

  return (
    <section className="border-t border-slate-200 p-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Database className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
            <h3 className="truncate text-xs font-bold text-slate-900">
              銘柄データソース
            </h3>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              isFinCore
                ? "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]"
                : "border-slate-200 bg-slate-100 text-slate-600"
            }`}
          >
            <span>{sourceLabel}</span>
          </span>
        </div>

        <dl className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">格納銘柄数</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {status ? `${status.count.toLocaleString("ja-JP")} 銘柄` : "読込中..."}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">データ基準日</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {status ? referenceDate : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">最終同期日時</dt>
            <dd className="font-semibold text-slate-800 tabular-nums">
              {formatDateTime(status?.syncedAt ?? null)}
            </dd>
          </div>
        </dl>

        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-600 select-none">
          <input
            type="checkbox"
            checked={forceSync}
            onChange={(e) => setForceSync(e.target.checked)}
            disabled={syncing}
            className="h-3.5 w-3.5 rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F]"
          />
          <span>バージョン一致時も強制再取得する</span>
        </label>

        <button
          type="button"
          onClick={() => void handleManualSync()}
          disabled={syncing}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:opacity-50"
        >
          {syncing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>{syncing ? "同期中..." : "最新データを手動同期"}</span>
        </button>

        {feedback && (
          <div
            className={`flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${
              feedback.type === "success"
                ? "border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]"
                : feedback.type === "warning"
                  ? "border-amber-200 bg-[#FFFBEB] text-[#92400E]"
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

        {!feedback && status?.error && (
          <div className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {status.error}
              {status.notice ? ` ${status.notice}` : ""}
            </span>
          </div>
        )}

        {!feedback && !status?.error && status?.usedFallback && status.notice && (
          <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-[#FFFBEB] px-3 py-2 text-[11px] leading-relaxed text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{status.notice}</span>
          </div>
        )}
      </div>
    </section>
  );
}
