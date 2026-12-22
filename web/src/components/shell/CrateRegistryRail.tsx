"use client";

import clsx from "clsx";
import {
  Activity,
  Award,
  Bug,
  Code2,
  Download,
  FileCode2,
  FileText,
  Sliders,
} from "lucide-react";
import { CaliperNotch } from "@/components/ui/CaliperPrimitives";
import { getExportUrl } from "@/lib/caliper.api";
import type { WorkspaceView } from "@/hooks/useCaliperWorkspace";
import type { KernelDetail, KernelSummary, VerifyResult } from "@/types/caliper";

interface CrateRegistryRailProps {
  kernels: KernelSummary[];
  activeKernel: KernelDetail | null;
  activeView: WorkspaceView;
  selectedLeftFile: string;
  verifyResults: Record<string, VerifyResult>;
  verifyingIds: Record<string, boolean>;
  onSelectKernel: (id: string) => void;
  onSelectView: (view: WorkspaceView) => void;
  onSelectLeftFile: (relPath: string) => void;
}

const NAV_MODES: Array<{ id: WorkspaceView; label: string; icon: typeof Code2 }> = [
  { id: "workbench", label: "Workbench", icon: Code2 },
  { id: "evaluator", label: "Evaluator", icon: Sliders },
  { id: "mutations", label: "Mutations", icon: Bug },
  { id: "certificate", label: "Certificate", icon: Award },
  { id: "audit", label: "Audit", icon: Activity },
];

export function CrateRegistryRail({
  kernels,
  activeKernel,
  activeView,
  selectedLeftFile,
  verifyResults,
  verifyingIds,
  onSelectKernel,
  onSelectView,
  onSelectLeftFile,
}: CrateRegistryRailProps) {
  return (
    <aside className="flex h-full shrink-0 border-r border-[#C7CDC5] bg-[#EAECE8]">
      <nav
        aria-label="Workspace modes"
        className="flex w-12 shrink-0 flex-col items-center border-r border-[#C7CDC5] bg-[#DFE2DC] py-2"
      >
        {NAV_MODES.map((mode) => {
          const Icon = mode.icon;
          const active = activeView === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onSelectView(mode.id)}
              title={mode.label}
              aria-label={mode.label}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "relative mb-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-[2px] transition-colors",
                active
                  ? "bg-[#F5F6F3] text-[#1E4D7B]"
                  : "text-[#525B62] hover:bg-[#EAECE8] hover:text-[#161A1D]"
              )}
            >
              {active && (
                <span
                  className="absolute inset-y-1.5 left-0 w-[3px] bg-[#1E4D7B]"
                  aria-hidden="true"
                />
              )}
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </nav>

      <div className="flex w-[248px] flex-col overflow-y-auto bg-[#F5F6F3]">
        <div className="border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-[0.01em] text-[#3A4248]">
              Verified crates
            </span>
            <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
              {kernels.length}
            </span>
          </div>
        </div>

        <ul className="divide-y divide-[#C7CDC5] border-b border-[#C7CDC5]">
          {kernels.map((k, index) => {
            const isSelected = activeKernel?.id === k.id;
            const live = verifyResults[k.id];
            const isRunning = Boolean(verifyingIds[k.id]);
            const effectiveSync = live?.sync.status ?? k.syncStatus;
            const isStale = !live && Boolean(k.lastVerdict?.stale);
            const status = isRunning
              ? "running"
              : effectiveSync === "drifted"
                ? "drifted"
                : isStale
                  ? "stale"
                  : live?.status ?? k.lastVerdict?.status ?? "unchecked";
            const durationMs = live?.durationMs ?? k.lastVerdict?.durationMs;

            return (
              <li key={k.id}>
                <button
                  type="button"
                  onClick={() => onSelectKernel(k.id)}
                  className={clsx(
                    "relative block w-full cursor-pointer px-3 py-2.5 text-left transition-colors",
                    isSelected ? "bg-[#DCE6F0]/55" : "hover:bg-[#EAECE8]/75"
                  )}
                >
                  {isSelected && (
                    <span
                      className="absolute inset-y-0 left-0 w-[3px] bg-[#1E4D7B]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[12.5px] font-semibold text-[#161A1D]">
                      {k.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[#525B62] tabular-nums">
                      ⌘{index + 1}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[#525B62]">{k.domain}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <CaliperNotch status={status} />
                    <span className="font-mono text-[10.5px] text-[#525B62] tabular-nums">
                      {durationMs !== undefined ? `${durationMs}ms` : `${k.clauseCount} thm`}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Active crate files */}
        {activeKernel && (
          <div className="flex flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
              <span className="text-[11px] font-semibold text-[#3A4248]">Crate files</span>
              <span className="font-mono text-[10.5px] text-[#525B62] tabular-nums">
                {activeKernel.files.length}
              </span>
            </div>
            <ul className="divide-y divide-[#EAECE8] py-1">
              {activeKernel.files.map((file) => {
                const isSelected = selectedLeftFile === file.relPath && activeView === "workbench";
                const isCode = file.language === "rattle" || file.language === "antt";
                return (
                  <li key={file.relPath}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLeftFile(file.relPath);
                        onSelectView("workbench");
                      }}
                      className={clsx(
                        "flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-[11px] transition-colors",
                        isSelected
                          ? "bg-[#DFE2DC] font-medium text-[#1E4D7B]"
                          : "text-[#3A4248] hover:bg-[#EAECE8]"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        {isCode ? (
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#525B62]" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#525B62]" />
                        )}
                        <span className="truncate">{file.relPath}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-[#525B62] tabular-nums">
                        {file.lineCount}L
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-auto border-t border-[#C7CDC5] bg-[#EAECE8] p-3">
              <a
                href={getExportUrl(activeKernel.id)}
                className="flex h-7 w-full items-center justify-center gap-1.5 rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] font-mono text-[11px] font-medium text-[#161A1D] transition-colors hover:border-[#1E4D7B] hover:text-[#1E4D7B]"
              >
                <Download className="h-3 w-3" />
                <span>Export Bazel .tar.gz</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
