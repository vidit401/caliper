"use client";

import React from "react";

const RATTLE_KEYWORDS = new Set([
  "pub",
  "const",
  "struct",
  "fn",
  "let",
  "if",
  "else",
  "return",
  "requires",
  "ensures",
  "ghost",
  "unsafe",
  "impl",
  "for",
  "while",
  "match",
  "use",
  "mod",
  "enum",
]);

const ANTT_KEYWORDS = new Set([
  "from",
  "use",
  "abbrev",
  "pub",
  "record",
  "where",
  "data",
  "unfolding",
  "mod",
  "ruleset",
  "let",
  "in",
  "elim",
  "cond",
  "Type",
]);

const ANTT_TACTICS = new Set([
  "omega",
  "grind",
  "grind_qf",
  "refl",
  "simp",
  "rw",
  "cc",
  "absurd",
]);

const TOKEN_RE =
  /(\/\/.*$|--.*$|#.*$|#!?\[[^\]]+\]|"[^"]*"|\?[A-Za-z_]\w*|\b\d+\b|[ℕℤ≡≢≤≥→×⊎⊢λ◌]|[A-Za-z_][A-Za-z0-9_-]*)/g;

export function HighlightedCodeLine({
  line,
  language,
}: {
  line: string;
  language: "rattle" | "antt" | "bazel" | "docker" | "json";
}) {
  if (!line) return <span>&nbsp;</span>;

  const trimmed = line.trimStart();
  if (
    (language === "rattle" && trimmed.startsWith("//")) ||
    (language === "antt" && trimmed.startsWith("--")) ||
    ((language === "bazel" || language === "docker") && trimmed.startsWith("#"))
  ) {
    return <span className="text-[#6B747B] italic">{line}</span>;
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TOKEN_RE)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      parts.push(line.slice(lastIndex, matchIndex));
    }
    const tok = match[0];
    let cls = "";

    if (tok.startsWith("//") || tok.startsWith("--") || (language === "bazel" && tok.startsWith("#"))) {
      cls = "text-[#6B747B] italic";
    } else if (tok.startsWith("#[") || tok.startsWith("#![")) {
      cls = "font-medium text-[#1E4D7B]";
    } else if (tok.startsWith('"')) {
      cls = "text-[#1D6342]";
    } else if (tok.startsWith("?")) {
      cls = "bg-[#F1E8D8] px-0.5 font-semibold text-[#8E5B13]";
    } else if (/^\d+$/.test(tok)) {
      cls = "text-[#7A4419]";
    } else if (/^[ℕℤ≡≢≤≥→×⊎⊢λ◌]$/.test(tok)) {
      cls = "font-semibold text-[#1E4D7B]";
    } else if (language === "rattle" && RATTLE_KEYWORDS.has(tok)) {
      cls = tok === "requires" || tok === "ensures" ? "font-semibold text-[#1E4D7B]" : "font-medium text-[#2E3840]";
    } else if (language === "antt" && ANTT_TACTICS.has(tok)) {
      cls = "font-semibold text-[#1D6342]";
    } else if (language === "antt" && ANTT_KEYWORDS.has(tok)) {
      cls = "font-medium text-[#2E3840]";
    }

    parts.push(
      cls ? (
        <span key={matchIndex} className={cls}>
          {tok}
        </span>
      ) : (
        <React.Fragment key={matchIndex}>{tok}</React.Fragment>
      )
    );
    lastIndex = matchIndex + tok.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return <>{parts}</>;
}
