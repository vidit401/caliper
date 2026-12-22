"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Copy, Download } from "lucide-react";
import { ActionButton, CaliperNotch } from "@/components/ui/CaliperPrimitives";
import type { AuditEntry } from "@/types/caliper";

interface AuditLedgerViewProps {
  entries: AuditEntry[];
}

const FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All" },
  { id: "verify", label: "Verify" },
  { id: "mutate", label: "Mutate" },
  { id: "evaluate", label: "Evaluate" },
  { id: "synthesize", label: "Synthesize" },
  { id: "certificate", label: "Certificate" },
];

export function AuditLedgerView({ entries }: AuditLedgerViewProps) {
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter !== "all" && e.action !== filter) return false;
      if (!q) return true;
      return (
        e.kernelName.toLowerCase().includes(q) ||
        e.detail.toLowerCase().includes(q) ||
        e.sha256.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, search]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caliper-audit-ledger-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copySha(entry: AuditEntry) {
    try {
      await navigator.clipboard.writeText(entry.sha256);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] pb-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#161A1D]">
            Proof & mutation audit ledger
          </h2>
          <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
            {filtered.length} recorded runs
          </span>
        </div>

        <ActionButton
          type="button"
          variant="secondary"
          onClick={exportJson}
          disabled={filtered.length === 0}
        >
          <Download className="h-3 w-3" />
          <span>Export JSON</span>
        </ActionButton>
      </div>

      {/* Filter bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap border border-[#C7CDC5] bg-[#DFE2DC]">
          {FILTERS.map((f, idx) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={clsx(
                "h-7 cursor-pointer px-2.5 text-[11.5px] font-medium transition-colors",
                idx > 0 && "border-l border-[#C7CDC5]",
                filter === f.id
                  ? "bg-[#F5F6F3] text-[#1E4D7B]"
                  : "text-[#525B62] hover:text-[#161A1D]"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by crate, detail, or sha256..."
          aria-label="Filter audit ledger"
          className="h-7 w-64 max-w-full rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] px-2.5 font-mono text-[11.5px] text-[#161A1D] placeholder:text-[#525B62]"
        />
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-auto border border-[#C7CDC5] bg-[#F5F6F3]">
        <table className="w-full border-collapse text-left font-mono text-[11px]">
          <thead className="sticky top-0 z-10 border-b border-[#C7CDC5] bg-[#EAECE8] text-[10.5px] font-semibold text-[#3A4248]">
            <tr>
              <th className="px-2 py-2">Time (UTC)</th>
              <th className="px-2 py-2">Crate</th>
              <th className="px-2 py-2">Action</th>
              <th className="px-2 py-2">Verdict</th>
              <th className="px-2 py-2 text-right">Time</th>
              <th className="px-2 py-2">Digest</th>
              <th className="px-2 py-2">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECE8]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-[#525B62]">
                  No recorded kernel runs match the current filter. Execute a check, mutation, or
                  symbolic reduction to populate the ledger.
                </td>
              </tr>
            ) : (
              filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#EAECE8]/65">
                  <td
                    className="whitespace-nowrap px-2 py-2 text-[10.5px] text-[#525B62] tabular-nums"
                    title={entry.timestamp}
                  >
                    {entry.timestamp.slice(5, 19).replace("T", " ")}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 font-sans text-[11.5px] font-medium text-[#161A1D]">
                    {entry.kernelName}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-[10.5px] text-[#3A4248]">
                    {entry.action}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <CaliperNotch status={entry.status} exitCode={entry.exitCode} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-[10.5px] text-[#3A4248] tabular-nums">
                    {entry.durationMs}ms
                  </td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <button
                      type="button"
                      onClick={() => copySha(entry)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] text-[#1E4D7B] hover:underline"
                      title={entry.sha256}
                    >
                      <span>{entry.sha256.slice(0, 8)}</span>
                      {copiedId === entry.id ? (
                        <Check className="h-3 w-3 text-[#1D6342]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </td>
                  <td className="break-words px-2 py-2 font-sans text-[11px] leading-[1.35] text-[#3A4248]">
                    {entry.detail}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
