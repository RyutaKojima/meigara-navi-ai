"use client";

import { useState } from "react";
import {
  Bookmark,
  Check,
  MessageCircle,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { WatchlistItem } from "@/types/user";

interface WatchlistPanelProps {
  items: WatchlistItem[];
  onUpdateReason: (id: string, reason: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onAskAboutWatchlistItem: (item: WatchlistItem) => void;
  onAskComplementary?: () => void;
}

export function WatchlistPanel({
  items,
  onUpdateReason,
  onRemove,
  onAskAboutWatchlistItem,
  onAskComplementary,
}: WatchlistPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const startEdit = (item: WatchlistItem) => {
    setEditingId(item.id);
    setDraft(item.reason);
  };

  const commitEdit = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateReason(id, draft);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
          <Bookmark className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-bold text-slate-800">
          ウォッチリストは空です
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          チャットの検索結果やAI提案カードの「ウォッチ保存」を押すと、選定理由メモやタグと一緒にここへ保存されます。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 p-3.5">
      <div className="flex items-center justify-between px-0.5 text-xs text-slate-500">
        <span>保存済み銘柄</span>
        <span className="font-semibold text-slate-700 tabular-nums">
          {items.length}件
        </span>
      </div>

      {onAskComplementary && (
        <button
          type="button"
          onClick={onAskComplementary}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0D9488]/30 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>偏りを分析し、補完銘柄をAI提案</span>
        </button>
      )}

      {items.map((item) => {
        const isEditing = editingId === item.id;
        return (
          <article
            key={item.id}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                    {item.stockCode}
                  </span>
                  <span className="truncate text-[10px] text-slate-500">
                    {item.sector}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
                  {item.stockName}
                </h3>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="text-xs font-bold text-slate-900">
                  {item.priceAtSave !== null && Number.isFinite(item.priceAtSave)
                    ? `¥${item.priceAtSave.toLocaleString("ja-JP")}`
                    : "—"}
                </div>
                <div className="text-[10px] font-semibold text-[#0D9488]">
                  {item.dividendYieldAtSave !== null &&
                  Number.isFinite(item.dividendYieldAtSave)
                    ? `配当 ${item.dividendYieldAtSave.toFixed(2)}%`
                    : "配当 —"}
                </div>
              </div>
            </div>

            {item.tags && item.tags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {item.tags.map((tag, idx) => (
                  <span
                    key={`${tag}-${idx}`}
                    className="rounded-full border border-[#0D9488]/25 bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-medium text-[#0F766E]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {isEditing ? (
              <div className="mt-2.5 space-y-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={2}
                  placeholder="選定理由や今後チェックしたいポイント"
                  className="w-full resize-none rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <X className="h-3 w-3" />
                    キャンセル
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void commitEdit(item.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#162C49] disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" />
                    保存
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs leading-relaxed text-slate-700">
                {item.reason ? (
                  item.reason
                ) : (
                  <span className="text-slate-400">
                    選定理由メモはまだありません
                  </span>
                )}
              </div>
            )}

            <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAskAboutWatchlistItem(item)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/10"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                AIに聞く
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="h-3 w-3" />
                  メモ
                </button>
                <button
                  type="button"
                  onClick={() => void onRemove(item.id)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                  aria-label={`${item.stockName}をウォッチリストから削除`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
