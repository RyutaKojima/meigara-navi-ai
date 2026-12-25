"use client";

import { useState } from "react";
import { Check, Save, Sparkles } from "lucide-react";
import {
  INVESTMENT_HORIZON_LABELS,
  PRIORITY_OPTIONS,
  RISK_TOLERANCE_LABELS,
  type InvestmentHorizon,
  type RiskTolerance,
  type UserProfile,
} from "@/types/user";

interface ProfilePanelProps {
  profile: UserProfile | null;
  onSaveProfile: (
    updates: Omit<UserProfile, "id" | "updatedAt">
  ) => Promise<void>;
  onAskProposalFromProfile?: () => void;
}

export function ProfilePanel({
  profile,
  onSaveProfile,
  onAskProposalFromProfile,
}: ProfilePanelProps) {
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>(
    profile?.riskTolerance ?? "medium"
  );
  const [investmentHorizon, setInvestmentHorizon] =
    useState<InvestmentHorizon>(profile?.investmentHorizon ?? "long");
  const [priorities, setPriorities] = useState<string[]>(
    profile?.priorities ?? []
  );
  const [budgetNote, setBudgetNote] = useState(profile?.budgetNote ?? "");
  const [freeNote, setFreeNote] = useState(profile?.freeNote ?? "");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const togglePriority = (label: string) => {
    setPriorities((prev) =>
      prev.includes(label) ? prev.filter((p) => p !== label) : [...prev, label]
    );
  };

  const persistCurrentProfile = async () => {
    await onSaveProfile({
      riskTolerance,
      investmentHorizon,
      priorities,
      budgetNote: budgetNote.trim(),
      freeNote: freeNote.trim(),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await persistCurrentProfile();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleAskProposal = async () => {
    if (!onAskProposalFromProfile || saving) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await persistCurrentProfile();
      onAskProposalFromProfile();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-4">
      <p className="text-xs leading-relaxed text-slate-600">
        ここで設定した方針はブラウザ内（IndexedDB）に保存され、AIとの対話や条件案の提案に反映されます。
      </p>

      {/* リスク許容度 */}
      <div>
        <label className="block text-xs font-bold text-slate-800">
          リスク許容度
        </label>
        <div className="mt-1.5 grid gap-1.5">
          {(Object.keys(RISK_TOLERANCE_LABELS) as RiskTolerance[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRiskTolerance(key)}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  riskTolerance === key
                    ? "border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#1E3A5F] font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {RISK_TOLERANCE_LABELS[key]}
              </button>
            )
          )}
        </div>
      </div>

      {/* 想定投資期間 */}
      <div>
        <label className="block text-xs font-bold text-slate-800">
          想定投資期間
        </label>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {(Object.keys(INVESTMENT_HORIZON_LABELS) as InvestmentHorizon[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setInvestmentHorizon(key)}
                className={`rounded-lg border px-2 py-2 text-center text-[11px] font-medium transition-colors ${
                  investmentHorizon === key
                    ? "border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#1E3A5F] font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {INVESTMENT_HORIZON_LABELS[key]}
              </button>
            )
          )}
        </div>
      </div>

      {/* 重視する投資軸 */}
      <div>
        <label className="block text-xs font-bold text-slate-800">
          重視する軸（複数選択可）
        </label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {PRIORITY_OPTIONS.map((option) => {
            const active = priorities.includes(option);
            return (
              <button
                key={option}
                type="button"
                onClick={() => togglePriority(option)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#0D9488] bg-[#F0FDFA] text-[#0F766E] font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      {/* 予算メモ */}
      <div>
        <label
          htmlFor="profile-budget"
          className="block text-xs font-bold text-slate-800"
        >
          1銘柄あたりの予算目安（任意）
        </label>
        <input
          id="profile-budget"
          type="text"
          value={budgetNote}
          onChange={(e) => setBudgetNote(e.target.value)}
          placeholder="例：10〜30万円程度（100株あたり）"
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
        />
      </div>

      {/* 自由メモ */}
      <div>
        <label
          htmlFor="profile-note"
          className="block text-xs font-bold text-slate-800"
        >
          その他の方針・学びたいテーマ（任意）
        </label>
        <textarea
          id="profile-note"
          rows={3}
          value={freeNote}
          onChange={(e) => setFreeNote(e.target.value)}
          placeholder="例：景気変動が大きい業種は控えたい／連続増配やキャッシュフローの見方を学びたい"
          className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49] disabled:opacity-50"
      >
        {savedNotice ? (
          <>
            <Check className="h-4 w-4" />
            <span>投資方針を保存しました</span>
          </>
        ) : (
          <>
            <Save className="h-4 w-4" />
            <span>{saving ? "保存中..." : "投資方針を保存"}</span>
          </>
        )}
      </button>

      {onAskProposalFromProfile && (
        <button
          type="button"
          onClick={() => void handleAskProposal()}
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0D9488]/35 bg-[#F0FDFA] px-4 py-2.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>この方針でAIに個別銘柄を提案してもらう</span>
        </button>
      )}
    </form>
  );
}
