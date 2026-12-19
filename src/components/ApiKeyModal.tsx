"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  clearStoredApiKey,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_PRESETS,
  getStoredApiKey,
  getStoredModel,
  saveStoredApiKey,
  saveStoredModel,
} from "@/lib/apiKeyStorage";

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  onChange: (hasKey: boolean) => void;
}

function ApiKeyModalContent({
  onClose,
  onChange,
}: Omit<ApiKeyModalProps, "open">) {
  const [apiKeyDraft, setApiKeyDraft] = useState(() => getStoredApiKey());
  const [modelDraft, setModelDraft] = useState(() => getStoredModel());
  const [showKey, setShowKey] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(() =>
    Boolean(getStoredApiKey())
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = apiKeyDraft.trim();
    const trimmedModel = modelDraft.trim() || DEFAULT_GEMINI_MODEL;

    saveStoredModel(trimmedModel);
    if (!trimmedKey) {
      clearStoredApiKey();
      setHasSavedKey(false);
      onChange(false);
      setFeedback("APIキーが空のため、保存済みのキーを削除しました。");
      return;
    }

    saveStoredApiKey(trimmedKey);
    setHasSavedKey(true);
    onChange(true);
    setFeedback("このブラウザにAPIキーとモデル設定を保存しました。");
    setTimeout(() => onClose(), 550);
  };

  const handleDelete = () => {
    clearStoredApiKey();
    setApiKeyDraft("");
    setHasSavedKey(false);
    onChange(false);
    setFeedback("保存済みのAPIキーを削除しました。");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A5F]/10 text-[#1E3A5F]">
              <KeyRound className="h-4 w-4" />
            </div>
            <h2
              id="api-key-modal-title"
              className="text-sm font-bold text-slate-900"
            >
              Gemini APIキー設定
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 px-5 py-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
              <span>
                APIキーはこのブラウザの{" "}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-slate-700">
                  localStorage
                </code>{" "}
                のみに保存され、サーバー側や将来のクラウド同期には保存されません。共有PCでは利用後に削除してください。
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="gemini-api-key-input"
                className="text-xs font-bold text-slate-800"
              >
                Gemini API キー
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A5F] hover:underline"
              >
                <span>Google AI Studioで取得</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="relative mt-1.5">
              <input
                id="gemini-api-key-input"
                type={showKey ? "text" : "password"}
                value={apiKeyDraft}
                onChange={(e) => setApiKeyDraft(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="AIza..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "APIキーを隠す" : "APIキーを表示"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="gemini-model-input"
              className="block text-xs font-bold text-slate-800"
            >
              使用モデル名
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {GEMINI_MODEL_PRESETS.map((preset) => {
                const active = modelDraft.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setModelDraft(preset)}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      active
                        ? "border-[#0D9488] bg-[#F0FDFA] font-semibold text-[#0F766E]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              id="gemini-model-input"
              type="text"
              value={modelDraft}
              onChange={(e) => setModelDraft(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={DEFAULT_GEMINI_MODEL}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          {feedback && (
            <div className="flex items-center gap-1.5 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-3 py-2 text-xs font-medium text-[#0F766E]">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {hasSavedKey ? (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>キーを削除</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                閉じる
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#162C49]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>保存する</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ApiKeyModal({ open, onClose, onChange }: ApiKeyModalProps) {
  if (!open) return null;
  return <ApiKeyModalContent onClose={onClose} onChange={onChange} />;
}
