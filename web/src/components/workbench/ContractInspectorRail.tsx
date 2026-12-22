"use client";

import { useState } from "react";
import clsx from "clsx";
import { Cpu, RefreshCw, RotateCcw, SearchCode } from "lucide-react";
import { ActionButton, CaliperNotch } from "@/components/ui/CaliperPrimitives";
import { UnfoldingGraphSvg } from "./UnfoldingGraphSvg";
import type { KernelDetail, ProbeResult, ToolchainInfo, VerifyResult } from "@/types/caliper";

interface ContractInspectorRailProps {
  kernel: KernelDetail;
  toolchain: ToolchainInfo;
  activeClauseId: string | null;
  verifyResult: VerifyResult | undefined;
  probeResult: ProbeResult | null;
  isProbing: boolean;
  isSynthesizing: boolean;
  onSelectClause: (clauseId: string) => void;
  onProbeSymbol: (symbol: string) => void;
  onSynthesize: (params: Record<string, number>, reset?: boolean) => void;
}

export function ContractInspectorRail({
  kernel,
  toolchain,
  activeClauseId,
  verifyResult,
  probeResult,
  isProbing,
  isSynthesizing,
  onSelectClause,
  onProbeSymbol,
  onSynthesize,
}: ContractInspectorRailProps) {
  const [paramDrafts, setParamDrafts] = useState<Record<string, number>>(() =>
    Object.fromEntries(kernel.parameters.map((p) => [p.key, p.currentValue]))
  );

  const verdictStatus = verifyResult?.status ?? kernel.lastVerdict?.status ?? "unchecked";
  const isStale = !verifyResult && Boolean(kernel.lastVerdict?.stale);
  const activeSync = verifyResult?.sync ?? kernel.sync;
  const nativeStatus =
    verifyResult?.nativeVerification.status ??
    (toolchain.nativeRattleAvailable ? "unchecked" : "unavailable");
  const hasParamChanges = kernel.parameters.some((p) => paramDrafts[p.key] !== p.currentValue);
  const isNonDefault = kernel.parameters.some((p) => p.currentValue !== p.defaultValue);

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col overflow-y-auto border-l border-[#C7CDC5] bg-[#F5F6F3]">
      {/* 3-Axis Verification Status Matrix */}
      <div className="border-b border-[#C7CDC5]">
        <div className="flex items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <span className="text-[11px] font-semibold text-[#3A4248]">
            Verification status
          </span>
          <span className="font-mono text-[10px] text-[#525B62]">
            {toolchain.nativeRattleAvailable ? "x86-64 native" : "standalone AnTT"}
          </span>
        </div>

        <div className="divide-y divide-[#EAECE8] text-[11.5px]">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-[#3A4248]">Native Rattle (MIR)</span>
            <CaliperNotch
              status={
                nativeStatus === "verified"
                  ? "accepted"
                  : nativeStatus === "failed"
                    ? "refused"
                    : nativeStatus === "unchecked"
                      ? "unchecked"
                      : "unavailable"
              }
              label={
                nativeStatus === "verified"
                  ? "Verified"
                  : nativeStatus === "failed"
                    ? "Failed"
                    : nativeStatus === "unchecked"
                      ? "Ready"
                      : "x86-64 Linux only"
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-[#3A4248]">Standalone AnTT</span>
            <CaliperNotch
              status={isStale ? "stale" : verdictStatus}
              exitCode={isStale ? undefined : verifyResult?.exitCode ?? kernel.lastVerdict?.exitCode}
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-[#3A4248]">Source / spec sync</span>
            <CaliperNotch
              status={activeSync.status}
              label={
                activeSync.status === "synced"
                  ? `Synced (${activeSync.checkedConstants}c / ${activeSync.checkedFunctions}f)`
                  : `Drifted (${activeSync.mismatches.length})`
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#EAECE8]/45 px-3 py-1.5 font-mono text-[10px] text-[#525B62]">
            <span title={activeSync.rtSha256}>rt: {activeSync.rtSha256.slice(0, 10)}</span>
            <span title={activeSync.anttSha256}>antt: {activeSync.anttSha256.slice(0, 10)}</span>
          </div>
        </div>
      </div>

      {/* Section 1: Contract Obligation Matrix */}
      <div className="border-b border-[#C7CDC5]">
        <div className="flex items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <span className="text-[11px] font-semibold text-[#3A4248]">
            Contract obligations
          </span>
          <span className="font-mono text-[10.5px] text-[#525B62] tabular-nums">
            {kernel.clauses.length} clauses
          </span>
        </div>

        <ul className="divide-y divide-[#EAECE8]">
          {kernel.clauses.map((clause) => {
            const isSelected = clause.id === activeClauseId;
            return (
              <li
                key={clause.id}
                className={clsx(
                  "relative px-3 py-2 transition-colors",
                  isSelected ? "bg-[#DCE6F0]/60" : "hover:bg-[#EAECE8]/75"
                )}
              >
                {isSelected && (
                  <span
                    className="absolute inset-y-0 left-0 w-[3px] bg-[#1E4D7B]"
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectClause(clause.id)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="truncate font-mono text-[11.5px] font-semibold text-[#161A1D]">
                      {clause.theorem}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10.5px] text-[#525B62]">
                      {clause.fnName}() / L{clause.rtLineStart}–{clause.rtLineEnd}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="border border-[#C7CDC5] bg-[#EAECE8] px-1.5 py-0.5 font-mono text-[10px] text-[#1D6342]">
                      {clause.tactic}
                    </span>
                    <button
                      type="button"
                      onClick={() => onProbeSymbol(clause.theorem)}
                      title={`Run antt type on ${clause.theorem}`}
                      className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] text-[#525B62] hover:border-[#1E4D7B] hover:text-[#1E4D7B]"
                      aria-label={`Probe type of ${clause.theorem}`}
                    >
                      <SearchCode className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="mt-1 truncate font-mono text-[10.5px] text-[#3A4248]">
                  {clause.clauseText}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Live antt type probe output */}
        {(probeResult || isProbing) && (
          <div className="border-t border-[#C7CDC5] bg-[#DFE2DC]/75 p-2.5 font-mono text-[11px]">
            <div className="flex items-center justify-between text-[10.5px] text-[#525B62]">
              <span>antt type {probeResult?.symbol ?? "..."}</span>
              {probeResult && <span className="tabular-nums">{probeResult.durationMs}ms</span>}
            </div>
            {isProbing ? (
              <div className="mt-1 text-[#1E4D7B]">Querying AnTT elaborator...</div>
            ) : probeResult ? (
              <pre className="mt-1 whitespace-pre-wrap break-words text-[11px] text-[#161A1D]">
                {probeResult.typeOutput || probeResult.stderr}
              </pre>
            ) : null}
          </div>
        )}
      </div>

      {/* Section 2: Policy Parameter Synthesizer */}
      <div className="border-b border-[#C7CDC5]">
        <div className="flex items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <span className="text-[11px] font-semibold text-[#3A4248]">
            Policy parameter synthesizer
          </span>
          <CaliperNotch status={isSynthesizing ? "running" : verdictStatus} />
        </div>

        <div className="space-y-2.5 p-3">
          {kernel.parameters.map((param) => {
            const val = paramDrafts[param.key] ?? param.currentValue;
            const exceedsSafe = val > param.safeMax;
            return (
              <div key={param.key} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor={`param-${param.key}`}
                    className="text-[11.5px] font-medium text-[#161A1D]"
                  >
                    {param.label}
                  </label>
                  <span className="font-mono text-[10.5px] text-[#525B62]">
                    {param.key}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id={`param-${param.key}`}
                    type="number"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={val}
                    onChange={(e) =>
                      setParamDrafts((prev) => ({
                        ...prev,
                        [param.key]: Number(e.target.value),
                      }))
                    }
                    className={clsx(
                      "h-7 w-full rounded-[2px] border bg-[#EAECE8]/50 px-2 font-mono text-[12px] tabular-nums focus:bg-[#F5F6F3]",
                      exceedsSafe
                        ? "border-[#A82E26] text-[#A82E26]"
                        : "border-[#C7CDC5] text-[#161A1D]"
                    )}
                  />
                  <span className="w-12 shrink-0 text-right font-mono text-[10.5px] text-[#525B62]">
                    {param.unit}
                  </span>
                </div>
                {exceedsSafe && (
                  <div className="font-mono text-[10.5px] text-[#A82E26]">
                    Above proof bound ({param.safeMax}); AnTT will likely refuse this
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex items-center gap-2 pt-1">
            <ActionButton
              type="button"
              variant="primary"
              onClick={() => onSynthesize(paramDrafts, false)}
              disabled={isSynthesizing || !hasParamChanges || toolchain.readOnlyMode}
              className="flex-1"
            >
              <Cpu className="h-3 w-3" />
              <span>
                {toolchain.readOnlyMode
                  ? "Read-only mode"
                  : isSynthesizing
                    ? "Synthesizing"
                    : "Synthesize & prove"}
              </span>
            </ActionButton>
            {isNonDefault && !toolchain.readOnlyMode && (
              <ActionButton
                type="button"
                variant="secondary"
                onClick={() => onSynthesize({}, true)}
                disabled={isSynthesizing}
                title="Restore verified default parameters"
              >
                <RotateCcw className="h-3 w-3" />
              </ActionButton>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Unfolding & Proof Dependency Schematic */}
      <div className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#3A4248]">
            Unfolding dependency graph
          </span>
          <span className="flex items-center gap-2 font-mono text-[10px] text-[#525B62]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 bg-[#8E5B13]" />
              const
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 bg-[#1E4D7B]" />
              fn
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 bg-[#1D6342]" />
              thm
            </span>
          </span>
        </div>

        <UnfoldingGraphSvg
          nodes={kernel.graph.nodes}
          edges={kernel.graph.edges}
          clauses={kernel.clauses}
          activeClauseId={activeClauseId}
          onSelectClause={onSelectClause}
        />

        {isSynthesizing && (
          <div className="mt-2 flex items-center gap-1.5 font-mono text-[10.5px] text-[#1E4D7B]">
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>Re-verifying synthesized crate with AnTT...</span>
          </div>
        )}
      </div>
    </aside>
  );
}
