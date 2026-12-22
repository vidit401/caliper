"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { WorkspaceView } from "@/hooks/useCaliperWorkspace";
import type { KernelDetail, KernelSummary } from "@/types/caliper";

interface CommandPaletteProps {
  open: boolean;
  kernels: KernelSummary[];
  activeKernel: KernelDetail | null;
  onClose: () => void;
  onSelectKernel: (id: string) => void;
  onSelectView: (view: WorkspaceView) => void;
  onVerifyActive: () => void;
  onVerifyAll: () => void;
  onSelectClause: (clauseId: string) => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
}

export function CommandPalette({
  open,
  kernels,
  activeKernel,
  onClose,
  onSelectKernel,
  onSelectView,
  onVerifyActive,
  onVerifyAll,
  onSelectClause,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: "act:verify-active",
        group: "Kernel",
        label: `Check active crate (${activeKernel?.crateName ?? "none"})`,
        hint: "⌘↵",
        run: onVerifyActive,
      },
      {
        id: "act:verify-all",
        group: "Kernel",
        label: "Verify all five Rattle crates",
        hint: "antt check",
        run: onVerifyAll,
      },
      {
        id: "view:workbench",
        group: "Surface",
        label: "Open Contract-to-Proof Workbench",
        hint: "View",
        run: () => onSelectView("workbench"),
      },
      {
        id: "view:evaluator",
        group: "Surface",
        label: "Open Symbolic Evaluator (antt nf)",
        hint: "View",
        run: () => onSelectView("evaluator"),
      },
      {
        id: "view:mutations",
        group: "Surface",
        label: "Open Adversarial Fault Refuter",
        hint: "View",
        run: () => onSelectView("mutations"),
      },
      {
        id: "view:certificate",
        group: "Surface",
        label: "Open Standalone Proof Certificate",
        hint: "View",
        run: () => onSelectView("certificate"),
      },
      {
        id: "view:audit",
        group: "Surface",
        label: "Open Proof Audit Ledger",
        hint: "View",
        run: () => onSelectView("audit"),
      },
    ];

    kernels.forEach((k, idx) => {
      list.push({
        id: `crate:${k.id}`,
        group: "Crate",
        label: `${k.name} (${k.crateName})`,
        hint: `⌘${idx + 1}`,
        run: () => onSelectKernel(k.id),
      });
    });

    if (activeKernel) {
      for (const c of activeKernel.clauses) {
        list.push({
          id: `thm:${c.id}`,
          group: "Theorem",
          label: `${c.theorem} (${c.fnName})`,
          hint: c.tactic,
          run: () => {
            onSelectView("workbench");
            onSelectClause(c.id);
          },
        });
      }
    }

    return list;
  }, [
    activeKernel,
    kernels,
    onSelectClause,
    onSelectKernel,
    onSelectView,
    onVerifyActive,
    onVerifyAll,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        i.hint.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#161A1D]/35 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] border border-[#A6AFA5] bg-[#F5F6F3]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-[#525B62]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to crate, theorem, or AnTT command..."
            className="w-full bg-transparent font-mono text-[12px] text-[#161A1D] placeholder:text-[#525B62] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer p-1 text-[#525B62] hover:text-[#161A1D]"
            aria-label="Close palette"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <ul className="max-h-[340px] divide-y divide-[#EAECE8] overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center font-mono text-[11.5px] text-[#525B62]">
              No matching commands
            </li>
          ) : (
            filtered.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    item.run();
                    setQuery("");
                    onClose();
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-[#DCE6F0]/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="w-16 shrink-0 font-mono text-[10.5px] text-[#525B62]">
                      {item.group}
                    </span>
                    <span className="truncate text-[12px] text-[#161A1D]">{item.label}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] text-[#1E4D7B]">
                    {item.hint}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
