"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Compass,
  GitCompareArrows,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { AiProposalBundle, Stock, StockProposalItem } from "@/types/stock";
import type { WatchlistItem } from "@/types/user";

interface AiProposalSectionProps {
  bundle: AiProposalBundle;
  watchlistMap: Map<string, WatchlistItem>;
  onSaveWatchlist: (
    stock: Stock,
    reason: string,
    tags?: string[]
  ) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock: (stock: Stock) => void;
  onCompareStock: (stock: Stock) => void;
}

function formatMetric(
  value: number | null,
  suffix: string,
  digits = 1
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

function toFallbackStock(proposal: StockProposalItem): Stock {
  return {
    id: proposal.code,
    code: proposal.code,
    name: proposal.name,
    sector: proposal.sector,
    market: "東証",
    price: null,
    per: null,
    pbr: null,
    dividendYield: null,
    roe: null,
    equityRatio: null,
    revenueGrowth: null,
    marketCap: null,
    description: proposal.headline,
    dataDate: null,
    updatedAt: 0,
  };
}

interface ProposalStockCardProps {
  proposal: StockProposalItem;
  index: number;
  savedItem?: WatchlistItem;
  onSaveWatchlist: (
    stock: Stock,
    reason: string,
    tags?: string[]
  ) => Promise<void>;
  onRemoveWatchlist: (id: string) => Promise<void>;
  onAskAboutStock: (stock: Stock) => void;
  onCompareStock: (stock: Stock) => void;
}

function ProposalStockCard({
  proposal,
  index,
  savedItem,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
  onCompareStock,
}: ProposalStockCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [editingMemo, setEditingMemo] = useState(false);
  const [reasonDraft, setReasonDraft] = useState(
    savedItem?.reason ?? proposal.watchlistMemoDraft
  );
  const [saving, setSaving] = useState(false);

  const isSaved = Boolean(savedItem);
  const targetStock = proposal.stock ?? toFallbackStock(proposal);
  const hasPrice =
    proposal.stock !== null &&
    proposal.stock.price !== null &&
    Number.isFinite(proposal.stock.price);
  const isHighYield =
    proposal.stock !== null &&
    proposal.stock.dividendYield !== null &&
    Number.isFinite(proposal.stock.dividendYield) &&
    proposal.stock.dividendYield >= 3.5;

  const activeTags =
    savedItem?.tags && savedItem.tags.length > 0
      ? savedItem.tags
      : proposal.tags;

  const handleToggleWatchlist = async () => {
    if (isSaved) {
      setReasonDraft(savedItem?.reason || proposal.watchlistMemoDraft);
      setEditingMemo(true);
      return;
    }
    const initialDraft = proposal.watchlistMemoDraft || proposal.headline;
    setSaving(true);
    try {
      await onSaveWatchlist(targetStock, initialDraft, proposal.tags);
      setReasonDraft(initialDraft);
      setEditingMemo(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMemo = async () => {
    setSaving(true);
    try {
      await onSaveWatchlist(targetStock, reasonDraft, activeTags);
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

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-shadow hover:shadow-md">
      {/* ヘッダー行 */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-md bg-[#1E3A5F] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              提案 {index + 1}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
              {proposal.code}
            </span>
            {proposal.stock?.market && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                {proposal.stock.market}
              </span>
            )}
            <span className="text-[11px] text-slate-500">{proposal.sector}</span>
            {!proposal.inDatabase && (
              <span className="rounded-full border border-amber-300 bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                DB未収録・定性参考
              </span>
            )}
          </div>
          <h4 className="mt-1.5 text-base font-bold text-slate-900 break-words">
            {proposal.name}
          </h4>
          {proposal.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {proposal.tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  className="rounded-full border border-[#0D9488]/25 bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {proposal.inDatabase && (
          <div className="shrink-0 text-right">
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {hasPrice
                ? `¥${proposal.stock!.price!.toLocaleString("ja-JP")}`
                : "—"}
            </div>
            {hasPrice && (
              <div className="text-[10px] text-slate-400 tabular-nums">
                100株 ¥{(proposal.stock!.price! * 100).toLocaleString("ja-JP")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 一言キャッチコピー */}
      <div className="mt-3 rounded-lg border-l-4 border-[#0D9488] bg-[#F0FDFA]/70 px-3 py-2 text-xs font-semibold leading-relaxed text-[#0F766E]">
        {proposal.headline}
      </div>

      {/* 定量指標ストリップ（DB収録時） */}
      {proposal.stock ? (
        <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
          <dl className="grid grid-cols-3 gap-x-2 gap-y-2 text-center sm:grid-cols-6">
            <div>
              <dt className="text-[10px] font-medium text-slate-500">配当利回り</dt>
              <dd
                className={`mt-0.5 text-xs font-bold tabular-nums ${
                  isHighYield ? "text-[#0D9488]" : "text-slate-800"
                }`}
              >
                {formatMetric(proposal.stock.dividendYield, "%", 2)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium text-slate-500">予想PER</dt>
              <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                {formatMetric(proposal.stock.per, "倍", 1)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium text-slate-500">実績PBR</dt>
              <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                {formatMetric(proposal.stock.pbr, "倍", 2)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium text-slate-500">ROE</dt>
              <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                {formatMetric(proposal.stock.roe, "%", 1)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium text-slate-500">自己資本比率</dt>
              <dd className="mt-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                {formatMetric(proposal.stock.equityRatio, "%", 1)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium text-slate-500">売上成長率</dt>
              <dd
                className={`mt-0.5 text-xs font-semibold tabular-nums ${
                  proposal.stock.revenueGrowth !== null &&
                  proposal.stock.revenueGrowth < 0
                    ? "text-amber-700"
                    : "text-slate-800"
                }`}
              >
                {proposal.stock.revenueGrowth !== null &&
                proposal.stock.revenueGrowth > 0
                  ? "+"
                  : ""}
                {formatMetric(proposal.stock.revenueGrowth, "%", 1)}
              </dd>
            </div>
          </dl>
          {proposal.stock.dataDate && (
            <div className="mt-1.5 text-right text-[10px] text-slate-400 tabular-nums">
              データ基準日: {proposal.stock.dataDate}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-amber-200/80 bg-[#FFFBEB] px-3 py-2 text-[11px] leading-relaxed text-[#92400E]">
          現在の参照データベースに未収録のため、数値指標は表示していません。最新の株価・財務数値は証券会社や決算短信でご確認ください。
        </div>
      )}

      {/* 方針・要望との接点 */}
      <div className="mt-3 rounded-lg border border-[#1E3A5F]/15 bg-[#1E3A5F]/[0.03] px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E3A5F]">
          <Compass className="h-3.5 w-3.5 shrink-0" />
          <span>あなたの方針・要望との接点</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">
          {proposal.fitReason}
        </p>
      </div>

      {/* 詳細分析マトリクス折りたたみヘッダー */}
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-500">
          詳細分析（定性 × 定量 × 反論視点）
        </span>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          <span>{expanded ? "折りたたむ" : "詳細を表示"}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* 詳細分析 2x2 マトリクス */}
      {expanded && (
        <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
          {/* 1. 定性の強み */}
          <div className="rounded-lg border border-[#0D9488]/20 bg-[#F0FDFA]/50 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F766E]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>定性の強み・競争優位性</span>
            </div>
            {proposal.qualitativeStrengths.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-700 list-disc pl-4">
                {proposal.qualitativeStrengths.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">—</p>
            )}
          </div>

          {/* 2. 定量指標の読み解き */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E3A5F]">
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              <span>定量指標の読み解き</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              {proposal.quantitativeReading}
            </p>
          </div>

          {/* 3. 懸念点・反論視点 */}
          <div className="rounded-lg border border-amber-200/80 bg-[#FFFBEB]/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#92400E]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>懸念点・反論視点</span>
            </div>
            {proposal.risksAndCounterpoints.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-700 list-disc pl-4">
                {proposal.risksAndCounterpoints.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">—</p>
            )}
          </div>

          {/* 4. 決算・IRの確認ポイント */}
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#1E3A5F]" />
              <span>決算・IRの確認ポイント</span>
            </div>
            {proposal.checkpoints.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-700 list-disc pl-4">
                {proposal.checkpoints.map((cp, idx) => (
                  <li key={idx}>{cp}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">—</p>
            )}
          </div>
        </div>
      )}

      {/* メモ編集／アクションバー */}
      {editingMemo ? (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`proposal-memo-${proposal.code}-${index}`}
              className="text-[11px] font-semibold text-slate-700"
            >
              選定理由メモ（AI下書きを編集できます）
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
            id={`proposal-memo-${proposal.code}-${index}`}
            value={reasonDraft}
            onChange={(e) => setReasonDraft(e.target.value)}
            rows={2}
            placeholder="着眼点や今後チェックしたいポイント"
            className="w-full resize-none rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void handleRemove()}
              disabled={saving}
              className="text-[11px] font-medium text-rose-600 hover:underline disabled:opacity-50"
            >
              リストから外す
            </button>
            <button
              type="button"
              onClick={() => void handleSaveMemo()}
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#162C49] disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              <span>メモを保存</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => void handleToggleWatchlist()}
            disabled={saving}
            className={`inline-flex flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              isSaved
                ? "border border-[#0D9488]/40 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/60"
                : "border border-[#1E3A5F]/25 bg-[#1E3A5F]/5 text-[#1E3A5F] hover:bg-[#1E3A5F]/10"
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
                <span>ウォッチ保存（メモ案付き）</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onAskAboutStock(targetStock)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            title="この銘柄の懸念点や確認ポイントを深掘り質問"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>深掘り</span>
          </button>

          <button
            type="button"
            onClick={() => onCompareStock(targetStock)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-[#0D9488]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E]"
            title="同業他社や別軸の候補と比較質問"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span>競合・別軸と比較</span>
          </button>
        </div>
      )}
    </article>
  );
}

export function AiProposalSection({
  bundle,
  watchlistMap,
  onSaveWatchlist,
  onRemoveWatchlist,
  onAskAboutStock,
  onCompareStock,
}: AiProposalSectionProps) {
  return (
    <div className="rounded-xl border border-[#1E3A5F]/20 bg-gradient-to-b from-[#F0FDFA]/50 to-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E3A5F] px-2.5 py-0.5 text-[11px] font-bold text-white">
          <Sparkles className="h-3 w-3 text-teal-300" />
          <span>AI個別銘柄提案</span>
        </span>
        <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
          厳選 {bundle.proposals.length}銘柄
        </span>
      </div>

      <h3 className="mt-2.5 text-sm font-bold text-[#1E3A5F] sm:text-[15px]">
        {bundle.title}
      </h3>
      {bundle.summary && (
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {bundle.summary}
        </p>
      )}

      {bundle.selectionAxes.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {bundle.selectionAxes.map((axis, idx) => (
            <span
              key={`${axis}-${idx}`}
              className="inline-flex items-center rounded-full border border-[#0D9488]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]"
            >
              {axis}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 space-y-3">
        {bundle.proposals.map((proposal, idx) => (
          <ProposalStockCard
            key={`${proposal.code}-${idx}`}
            proposal={proposal}
            index={idx}
            savedItem={watchlistMap.get(`stock-${proposal.code}`)}
            onSaveWatchlist={onSaveWatchlist}
            onRemoveWatchlist={onRemoveWatchlist}
            onAskAboutStock={onAskAboutStock}
            onCompareStock={onCompareStock}
          />
        ))}
      </div>
    </div>
  );
}
