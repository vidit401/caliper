"use client";

import { Command, Menu, PanelRight, Play, ShieldCheck } from "lucide-react";
import { ActionButton, CaliperNotch, ElapsedTicker, LinearProgressRule } from "@/components/ui/CaliperPrimitives";
import type { KernelDetail, ToolchainInfo, VerifyResult } from "@/types/caliper";

interface TopInstrumentRailProps {
  toolchain: ToolchainInfo;
  activeKernel: KernelDetail | null;
  activeVerify: VerifyResult | undefined;
  isActiveVerifying: boolean;
  isVerifyingAll: boolean;
  verifyAllProgress: { done: number; total: number };
  verifiedCount: number;
  totalKernels: number;
  onVerifyActive: () => void;
  onVerifyAll: () => void;
  onOpenCommand: () => void;
  onToggleMobileRegistry: () => void;
  onToggleMobileInspector: () => void;
}

export function TopInstrumentRail({
  toolchain,
  activeKernel,
  activeVerify,
  isActiveVerifying,
  isVerifyingAll,
  verifyAllProgress,
  verifiedCount,
  totalKernels,
  onVerifyActive,
  onVerifyAll,
  onOpenCommand,
  onToggleMobileRegistry,
  onToggleMobileInspector,
}: TopInstrumentRailProps) {
  const syncStatus = activeVerify?.sync.status ?? activeKernel?.syncStatus ?? "synced";
  const isStale = !activeVerify && Boolean(activeKernel?.lastVerdict?.stale);
  const status = isActiveVerifying
    ? "running"
    : syncStatus === "drifted"
      ? "drifted"
      : isStale
        ? "stale"
        : activeVerify?.status ?? activeKernel?.lastVerdict?.status ?? "unchecked";
  const exitCode =
    isActiveVerifying || syncStatus === "drifted" || isStale
      ? undefined
      : activeVerify?.exitCode ?? activeKernel?.lastVerdict?.exitCode;

  return (
    <header className="sticky top-0 z-30 border-b border-[#C7CDC5] bg-[#DFE2DC]">
      <div className="flex h-11 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileRegistry}
            className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] text-[#161A1D] lg:hidden"
            aria-label="Toggle crate registry"
          >
            <Menu className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-2 border-r border-[#C7CDC5] pr-3">
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="1.5" y="1.5" width="15" height="15" stroke="#161A1D" strokeWidth="1.25" />
              <line x1="1.5" y1="6.5" x2="16.5" y2="6.5" stroke="#161A1D" strokeWidth="1.25" />
              <line x1="6.5" y1="6.5" x2="6.5" y2="16.5" stroke="#1E4D7B" strokeWidth="1.75" />
              <line x1="11.5" y1="6.5" x2="11.5" y2="12.5" stroke="#161A1D" strokeWidth="1.25" />
              <rect x="4" y="3.25" width="1.25" height="1.75" fill="#161A1D" />
              <rect x="8.5" y="3.25" width="1.25" height="1.75" fill="#161A1D" />
              <rect x="13" y="3.25" width="1.25" height="1.75" fill="#161A1D" />
            </svg>
            <span className="text-[13px] font-semibold tracking-[-0.02em] text-[#161A1D]">
              Caliper
            </span>
          </div>

          {activeKernel && (
            <div className="flex min-w-0 items-center gap-2.5 truncate">
              <span className="truncate font-mono text-[12px] font-medium text-[#161A1D]">
                {activeKernel.crateName}
              </span>
              <span className="hidden text-[#A6AFA5] sm:inline">/</span>
              <span className="hidden font-mono text-[11px] text-[#525B62] sm:inline">
                {activeKernel.target}
              </span>
              <div className="hidden border-l border-[#C7CDC5] pl-2.5 md:flex md:items-center md:gap-2">
                <CaliperNotch status={status} exitCode={exitCode} />
                <ElapsedTicker running={isActiveVerifying} />
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-3 border-r border-[#C7CDC5] pr-3 xl:flex">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#3A4248]">
              <span
                className={
                  toolchain.anttAvailable
                    ? "inline-block h-2 w-2 bg-[#1D6342]"
                    : "inline-block h-2 w-2 bg-[#A82E26]"
                }
              />
              <span>
                AnTT {toolchain.anttAvailable ? "native" : "missing"} ({toolchain.hostArch})
              </span>
            </div>
            <div className="font-mono text-[11px] text-[#525B62] tabular-nums">
              {verifiedCount}/{totalKernels} proved
            </div>
            {toolchain.readOnlyMode && (
              <div className="font-mono text-[11px] text-[#8E5B13]">Read-only</div>
            )}
          </div>

          <ActionButton
            type="button"
            variant="secondary"
            onClick={onOpenCommand}
            aria-label="Open command palette"
            className="hidden sm:inline-flex"
          >
            <Command className="h-3 w-3 text-[#525B62]" />
            <span className="font-mono text-[11px] text-[#525B62]">K</span>
          </ActionButton>

          <ActionButton
            type="button"
            variant="secondary"
            onClick={onVerifyAll}
            disabled={isVerifyingAll || !toolchain.anttAvailable}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#1E4D7B]" />
            <span>
              {isVerifyingAll
                ? `Sweeping ${verifyAllProgress.done}/${verifyAllProgress.total}`
                : "Verify all"}
            </span>
          </ActionButton>

          <ActionButton
            type="button"
            variant="primary"
            onClick={onVerifyActive}
            disabled={!activeKernel || isActiveVerifying || !toolchain.anttAvailable}
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{isActiveVerifying ? "Checking" : "Check crate"}</span>
          </ActionButton>

          <button
            type="button"
            onClick={onToggleMobileInspector}
            className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] text-[#161A1D] xl:hidden"
            aria-label="Toggle contract inspector"
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <LinearProgressRule active={isActiveVerifying || isVerifyingAll} />
    </header>
  );
}
