"use client";

import { useState } from "react";
import { Bookmark, BookmarkCheck, Check, MessageCircle, X } from "lucide-react";
import type { Stock } from "@/types/stock";
import type { WatchlistItem } from "@/types/user";

interface StockCardProps {
  stock: Stock;
  savedItem?: WatchlistItem;
  onSaveWatchlist: (stock: Stock, reason: string) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock?: (stock: Stock) => void;
}

function formatMetric(
  value: number | null,
  suffix: string,
  digits = 1
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

export function StockCard({
  stock,
  savedItem,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
}: StockCardProps) {
  const [editingMemo, setEditingMemo] = useState(false);
  const [reasonDraft, setReasonDraft] = useState(savedItem?.reason ?? "");
  const [saving, setSaving] = useState(false);

  const isSaved = Boolean(savedItem);

  const handleToggleWatchlist = async () => {
    if (isSaved) {
      setReasonDraft(savedItem?.reason ?? "");
      setEditingMemo(true);
      return;
    }
    setSaving(true);
    try {
      await onSaveWatchlist(stock, "");
      setReasonDraft("");
      setEditingMemo(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMemo = async () => {
    setSaving(true);
    try {
      await onSaveWatchlist(stock, reasonDraft);
      setEditingMemo(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!savedItem) return;
    setSaving(true);
    try {
      await onRemoveWatchlist(savedItem.id);
      setEditingMemo(false);
    } finally {
      setSaving(false);
    }
  };

  const hasPrice = stock.price !== null && Number.isFinite(stock.price);
  const isHighYield =
    stock.dividendYield !== null &&
    Number.isFinite(stock.dividendYield) &&
    stock.dividendYield >= 3.5;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
              {stock.code}
            </span>
            {stock.market && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                {stock.market}
              </span>
            )}
            {stock.sector && (
              <span className="text-[11px] text-slate-500 truncate">
                {stock.sector}
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
            {stock.name}
          </h3>
        </div>

        <div className="text-right shrink-0">
          <div className="text-sm font-bold text-slate-900 tabular-nums">
            {hasPrice ? `¥${stock.price!.toLocaleString("ja-JP")}` : "—"}
          </div>
          {hasPrice && (
            <div className="text-[10px] text-slate-400 tabular-nums">
              100株 ¥{(stock.price! * 100).toLocaleString("ja-JP")}
            </div>
          )}
        </div>
      </div>

      {stock.description && (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
          {stock.description}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-2 rounded-lg bg-slate-50 p-2.5 text-center">
        <div>
          <dt className="text-[10px] font-medium text-slate-500">配当利回り</dt>
          <dd
            className={`mt-0.5 text-xs font-bold tabular-nums ${
              isHighYield ? "text-[#0D9488]" : "text-slate-800"
            }`}
          >
            {formatMetric(stock.dividendYield, "%", 2)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium text-slate-500">予想PER</dt>
          <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
            {formatMetric(stock.per, "倍", 1)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium text-slate-500">実績PBR</dt>
          <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
            {formatMetric(stock.pbr, "倍", 2)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium text-slate-500">ROE</dt>
          <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
            {formatMetric(stock.roe, "%", 1)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium text-slate-500">自己資本比率</dt>
          <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
            {formatMetric(stock.equityRatio, "%", 1)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium text-slate-500">売上成長率</dt>
          <dd
            className={`mt-0.5 text-xs font-semibold tabular-nums ${
              stock.revenueGrowth !== null && stock.revenueGrowth < 0
                ? "text-amber-700"
                : "text-slate-800"
            }`}
          >
            {stock.revenueGrowth !== null && stock.revenueGrowth > 0 ? "+" : ""}
            {formatMetric(stock.revenueGrowth, "%", 1)}
          </dd>
        </div>
      </dl>

      {editingMemo ? (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`memo-${stock.code}`}
              className="text-[11px] font-semibold text-slate-700"
            >
              選定理由メモ（任意）
            </label>
            <button
              type="button"
              onClick={() => setEditingMemo(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              aria-label="メモ編集を閉じる"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            id={`memo-${stock.code}`}
            value={reasonDraft}
            onChange={(e) => setReasonDraft(e.target.value)}
            rows={2}
            placeholder="例：配当利回りが高く、財務も安定しているため決算を継続確認したい"
            className="w-full resize-none rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRemove}
              disabled={saving}
              className="text-[11px] font-medium text-rose-600 hover:underline disabled:opacity-50"
            >
              リストから外す
            </button>
            <button
              type="button"
              onClick={handleSaveMemo}
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#162C49] disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              メモを保存
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleWatchlist}
            disabled={saving}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              isSaved
                ? "border border-[#0D9488]/40 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/60"
                : "border border-slate-200 bg-white text-slate-700 hover:border-[#1E3A5F]/40 hover:text-[#1E3A5F]"
            }`}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>保存済み（メモ編集）</span>
              </>
            ) : (
              <>
                <Bookmark className="h-3.5 w-3.5" />
                <span>ウォッチ保存</span>
              </>
            )}
          </button>

          {onAskAboutStock && (
            <button
              type="button"
              onClick={() => onAskAboutStock(stock)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
              title="この銘柄の懸念点や確認ポイントを深掘り質問"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>深掘り</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
