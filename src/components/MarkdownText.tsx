"use client";

import React from "react";

interface MarkdownTextProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-[#1E3A5F]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

/**
 * AIの応答を安全（dangerouslySetInnerHTML不使用）に整形表示する簡易Markdownレンダラー。
 */
export function MarkdownText({ content }: MarkdownTextProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let keySeq = 0;

  const flushList = () => {
    if (listItems.length === 0 || !listType) return;
    if (listType === "ul") {
      blocks.push(
        <ul
          key={`list-${keySeq++}`}
          className="my-2 list-disc space-y-1 pl-5 text-slate-700"
        >
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol
          key={`list-${keySeq++}`}
          className="my-2 list-decimal space-y-1 pl-5 text-slate-700"
        >
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushList();
      continue;
    }

    if (line === "---" || line === "***") {
      flushList();
      blocks.push(
        <hr key={`hr-${keySeq++}`} className="my-3 border-slate-200" />
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? "mt-3 mb-1.5 text-base font-bold text-[#1E3A5F]"
          : level === 2
            ? "mt-3 mb-1 text-[15px] font-bold text-[#1E3A5F]"
            : "mt-2.5 mb-1 text-sm font-semibold text-slate-900";
      blocks.push(
        <p key={`h-${keySeq++}`} className={cls}>
          {renderInline(text)}
        </p>
      );
      continue;
    }

    const ulMatch = line.match(/^[-*・]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        flushList();
        listType = "ul";
      }
      listItems.push(ulMatch[1]);
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") {
        flushList();
        listType = "ol";
      }
      listItems.push(olMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${keySeq++}`} className="my-1.5 leading-relaxed text-slate-700">
        {renderInline(line)}
      </p>
    );
  }

  flushList();

  return <div className="text-[14px] break-words">{blocks}</div>;
}
