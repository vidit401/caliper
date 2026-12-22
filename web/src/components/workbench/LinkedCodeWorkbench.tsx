"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  HelpCircle,
  Play,
  RotateCcw,
  Save,
  Terminal,
} from "lucide-react";
import { ActionButton, CaliperNotch, ElapsedTicker } from "@/components/ui/CaliperPrimitives";
import { HighlightedCodeLine } from "./CodeLineRenderer";
import type { ContractClause, KernelDetail, VerifyResult } from "@/types/caliper";

interface LinkedCodeWorkbenchProps {
  kernel: KernelDetail;
  selectedLeftFile: string;
  activeClauseId: string | null;
  rtBuffer: string;
  anttBuffer: string;
  bufferDirty: boolean;
  verifyResult: VerifyResult | undefined;
  isVerifying: boolean;
  readOnlyMode: boolean;
  consoleOpen: boolean;
  onSelectLeftFile: (relPath: string) => void;
  onSelectClause: (clauseId: string | null) => void;
  onChangeRt: (value: string) => void;
  onChangeAntt: (value: string) => void;
  onRevertBuffers: () => void;
  onVerify: (opts?: {
    useBuffer?: boolean;
    allowHoles?: boolean;
    save?: boolean;
    rtContent?: string;
    anttContent?: string;
  }) => void;
  onProbeSymbol: (symbol: string) => void;
  onToggleConsole: () => void;
}

export function LinkedCodeWorkbench({
  kernel,
  selectedLeftFile,
  activeClauseId,
  rtBuffer,
  anttBuffer,
  bufferDirty,
  verifyResult,
  isVerifying,
  readOnlyMode,
  consoleOpen,
  onSelectLeftFile,
  onSelectClause,
  onChangeRt,
  onChangeAntt,
  onRevertBuffers,
  onVerify,
  onProbeSymbol,
  onToggleConsole,
}: LinkedCodeWorkbenchProps) {
  const [editMode, setEditMode] = useState(false);
  const rtScrollRef = useRef<HTMLDivElement | null>(null);
  const anttScrollRef = useRef<HTMLDivElement | null>(null);

  const activeClause: ContractClause | null = useMemo(
    () => kernel.clauses.find((c) => c.id === activeClauseId) ?? null,
    [kernel.clauses, activeClauseId]
  );

  useEffect(() => {
    if (editMode || !activeClause) return;
    const rtContainer = rtScrollRef.current;
    const anttContainer = anttScrollRef.current;
    const rtEl = rtContainer?.querySelector<HTMLElement>(
      `[data-rt-line="${activeClause.rtLineStart}"]`
    );
    const anttEl = anttContainer?.querySelector<HTMLElement>(
      `[data-antt-line="${activeClause.anttLineStart}"]`
    );
    if (rtContainer && rtEl) {
      rtContainer.scrollTo({
        top: Math.max(0, rtEl.offsetTop - 28),
        behavior: "smooth",
      });
    }
    if (anttContainer && anttEl) {
      anttContainer.scrollTo({
        top: Math.max(0, anttEl.offsetTop - 28),
        behavior: "smooth",
      });
    }
  }, [activeClause, editMode, selectedLeftFile]);

  const leftFileObj = useMemo(
    () => kernel.files.find((f) => f.relPath === selectedLeftFile) ?? kernel.files[0],
    [kernel.files, selectedLeftFile]
  );

  const isViewingRt = leftFileObj?.relPath === "src/lib.rt";
  const leftContent = isViewingRt ? rtBuffer : leftFileObj?.content ?? "";
  const leftLines = useMemo(() => leftContent.split("\n"), [leftContent]);
  const anttLines = useMemo(() => anttBuffer.split("\n"), [anttBuffer]);

  const errorLineSet = useMemo(() => {
    const set = new Set<number>();
    if (verifyResult?.diagnostics) {
      for (const d of verifyResult.diagnostics) {
        if (d.line) set.add(d.line);
      }
    }
    return set;
  }, [verifyResult]);

  function findClauseForRtLine(lineNum: number): ContractClause | undefined {
    if (!isViewingRt) return undefined;
    return kernel.clauses.find((c) => lineNum >= c.rtLineStart && lineNum <= c.rtLineEnd);
  }

  function findClauseForAnttLine(lineNum: number): ContractClause | undefined {
    return kernel.clauses.find((c) => lineNum >= c.anttLineStart && lineNum <= c.anttLineEnd);
  }

  function insertHoleProbe() {
    if (!activeClause) return;
    const lines = anttBuffer.split("\n");
    const targetIdx = Math.min(lines.length - 1, Math.max(0, activeClause.anttLineEnd - 1));
    const current = lines[targetIdx] ?? "";
    const eqIdx = current.indexOf("=");
    if (eqIdx !== -1) {
      lines[targetIdx] = `${current.slice(0, eqIdx + 1)} ?goal_probe`;
      onChangeAntt(lines.join("\n"));
      setEditMode(true);
    }
  }

  function simulateRtDrift() {
    // Modify only src/lib.rt so verify/src/Lib.antt still passes while drift detection catches the divergence
    const constMatch = rtBuffer.match(/^pub const ([A-Z0-9_]+): u64 = (\d+);/m);
    if (constMatch) {
      const nextVal = Number(constMatch[2]) + 77;
      const driftedRt = rtBuffer.replace(
        constMatch[0],
        `pub const ${constMatch[1]}: u64 = ${nextVal};`
      );
      onSelectLeftFile("src/lib.rt");
      onChangeRt(driftedRt);
      setEditMode(true);
      onVerify({ useBuffer: true, rtContent: driftedRt, anttContent: anttBuffer, save: false });
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Workbench toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <div className="inline-flex border border-[#C7CDC5] bg-[#DFE2DC]">
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className={clsx(
                "flex h-6 cursor-pointer items-center gap-1.5 px-2.5 text-[11.5px] font-medium transition-colors",
                !editMode ? "bg-[#F5F6F3] text-[#1E4D7B]" : "text-[#525B62] hover:text-[#161A1D]"
              )}
            >
              <Eye className="h-3 w-3" />
              <span>Linked inspect</span>
            </button>
            <button
              type="button"
              onClick={() => setEditMode(true)}
              className={clsx(
                "flex h-6 cursor-pointer items-center gap-1.5 border-l border-[#C7CDC5] px-2.5 text-[11.5px] font-medium transition-colors",
                editMode ? "bg-[#F5F6F3] text-[#1E4D7B]" : "text-[#525B62] hover:text-[#161A1D]"
              )}
            >
              <Edit3 className="h-3 w-3" />
              <span>Live edit</span>
            </button>
          </div>

          {bufferDirty && (
            <span className="font-mono text-[11px] font-medium text-[#8E5B13]">
              Modified buffer
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ActionButton
            type="button"
            variant="secondary"
            onClick={simulateRtDrift}
            title="Sabotage only src/lib.rt to test that Caliper flags source/spec drift even when AnTT still passes"
          >
            <AlertTriangle className="h-3 w-3 text-[#A82E26]" />
            <span>Test .rt drift</span>
          </ActionButton>

          <ActionButton
            type="button"
            variant="secondary"
            onClick={insertHoleProbe}
            disabled={!activeClause}
            title="Replace active theorem proof with ?goal_probe to inspect AnTT open goal"
          >
            <HelpCircle className="h-3 w-3 text-[#8E5B13]" />
            <span>Insert ?hole</span>
          </ActionButton>

          {bufferDirty && (
            <ActionButton type="button" variant="ghost" onClick={onRevertBuffers}>
              <RotateCcw className="h-3 w-3" />
              <span>Revert</span>
            </ActionButton>
          )}

          <ActionButton
            type="button"
            variant="secondary"
            onClick={() => onVerify({ useBuffer: true, allowHoles: true, save: false })}
            disabled={isVerifying}
          >
            <Play className="h-3 w-3" />
            <span>Check w/ holes</span>
          </ActionButton>

          {bufferDirty && !readOnlyMode && (
            <ActionButton
              type="button"
              variant="primary"
              onClick={() => onVerify({ useBuffer: true, allowHoles: false, save: true })}
              disabled={isVerifying}
            >
              <Save className="h-3 w-3" />
              <span>Save & verify</span>
            </ActionButton>
          )}
        </div>
      </div>

      {/* Dual Linked Panes: Rattle .rt (Left) <-> AnTT .antt (Right) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#C7CDC5] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* LEFT PANE: Rattle Source or Selected Crate Artifact */}
        <section className="flex min-h-[280px] flex-col bg-[#F5F6F3]">
          <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#C7CDC5] bg-[#DFE2DC]/75 px-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11.5px] font-semibold text-[#161A1D]">
                {leftFileObj?.relPath ?? "src/lib.rt"}
              </span>
              {!isViewingRt && (
                <button
                  type="button"
                  onClick={() => onSelectLeftFile("src/lib.rt")}
                  className="cursor-pointer font-mono text-[10.5px] text-[#1E4D7B] underline-offset-2 hover:underline"
                >
                  back to src/lib.rt
                </button>
              )}
            </div>
            <span className="font-mono text-[10.5px] text-[#525B62] tabular-nums">
              {leftFileObj?.language ?? "rattle"} / {leftLines.length} lines
            </span>
          </div>

          <div ref={rtScrollRef} className="relative min-h-0 flex-1 overflow-auto">
            {editMode && isViewingRt ? (
              <textarea
                value={rtBuffer}
                onChange={(e) => onChangeRt(e.target.value)}
                spellCheck={false}
                aria-label="Rattle source editor"
                className="h-full min-h-[340px] w-full resize-none bg-[#F5F6F3] p-3 font-mono text-[12px] leading-[1.6] text-[#161A1D] focus:outline-none"
              />
            ) : (
              <div className="py-1.5 font-mono text-[11.5px] leading-[1.65]">
                {leftLines.map((line, i) => {
                  const lineNum = i + 1;
                  const linked = findClauseForRtLine(lineNum);
                  const isActive =
                    isViewingRt &&
                    activeClause !== null &&
                    lineNum >= activeClause.rtLineStart &&
                    lineNum <= activeClause.rtLineEnd;

                  return (
                    <div
                      key={lineNum}
                      data-rt-line={lineNum}
                      onClick={() => linked && onSelectClause(linked.id)}
                      className={clsx(
                        "group flex items-start pr-3",
                        linked && "cursor-pointer",
                        isActive
                          ? "bg-[#DCE6F0]/75"
                          : linked
                            ? "hover:bg-[#EAECE8]/80"
                            : ""
                      )}
                    >
                      <span
                        className={clsx(
                          "w-10 shrink-0 select-none border-r border-[#C7CDC5]/70 pr-2 text-right text-[10.5px] tabular-nums",
                          isActive
                            ? "border-r-[#1E4D7B] bg-[#DCE6F0] font-semibold text-[#1E4D7B]"
                            : "bg-[#DFE2DC]/45 text-[#525B62]"
                        )}
                      >
                        {lineNum}
                      </span>
                      <pre className="m-0 flex-1 overflow-x-visible whitespace-pre pl-3">
                        <HighlightedCodeLine
                          line={line}
                          language={leftFileObj?.language ?? "rattle"}
                        />
                      </pre>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: Live AnTT Specification & Proofs */}
        <section className="flex min-h-[280px] flex-col bg-[#F5F6F3]">
          <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[#C7CDC5] bg-[#DFE2DC]/75 px-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#161A1D]">
                verify/src/Lib.antt
              </span>
              {activeClause && (
                <button
                  type="button"
                  onClick={() => onProbeSymbol(activeClause.theorem)}
                  title={`Run antt type on ${activeClause.theorem}`}
                  className="min-w-0 cursor-pointer truncate font-mono text-[10.5px] text-[#1E4D7B] underline-offset-2 hover:underline"
                >
                  probe {activeClause.theorem}
                </button>
              )}
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[10.5px] text-[#525B62] tabular-nums">
              AnTT / {anttLines.length}L
            </span>
          </div>

          <div ref={anttScrollRef} className="relative min-h-0 flex-1 overflow-auto">
            {editMode ? (
              <textarea
                value={anttBuffer}
                onChange={(e) => onChangeAntt(e.target.value)}
                spellCheck={false}
                aria-label="AnTT proof editor"
                className="h-full min-h-[340px] w-full resize-none bg-[#F5F6F3] p-3 font-mono text-[12px] leading-[1.6] text-[#161A1D] focus:outline-none"
              />
            ) : (
              <div className="py-1.5 font-mono text-[11.5px] leading-[1.65]">
                {anttLines.map((line, i) => {
                  const lineNum = i + 1;
                  const linked = findClauseForAnttLine(lineNum);
                  const isActive =
                    activeClause !== null &&
                    lineNum >= activeClause.anttLineStart &&
                    lineNum <= activeClause.anttLineEnd;
                  const isErrLine = errorLineSet.has(lineNum);

                  return (
                    <div
                      key={lineNum}
                      data-antt-line={lineNum}
                      onClick={() => linked && onSelectClause(linked.id)}
                      className={clsx(
                        "flex items-start pr-3",
                        linked && "cursor-pointer",
                        isErrLine
                          ? "bg-[#F2DFDD]"
                          : isActive
                            ? "bg-[#DCE6F0]/75"
                            : linked
                              ? "hover:bg-[#EAECE8]/80"
                              : ""
                      )}
                    >
                      <span
                        className={clsx(
                          "w-10 shrink-0 select-none border-r border-[#C7CDC5]/70 pr-2 text-right text-[10.5px] tabular-nums",
                          isErrLine
                            ? "border-r-[#A82E26] bg-[#F2DFDD] font-semibold text-[#A82E26]"
                            : isActive
                              ? "border-r-[#1E4D7B] bg-[#DCE6F0] font-semibold text-[#1E4D7B]"
                              : "bg-[#DFE2DC]/45 text-[#525B62]"
                        )}
                      >
                        {lineNum}
                      </span>
                      <pre className="m-0 flex-1 overflow-x-visible whitespace-pre pl-3">
                        <HighlightedCodeLine line={line} language="antt" />
                      </pre>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom AnTT Kernel Console & Verification Output Dock */}
      <section className="shrink-0 border-t border-[#C7CDC5] bg-[#EAECE8]">
        <button
          type="button"
          onClick={onToggleConsole}
          className="flex h-8 w-full cursor-pointer items-center justify-between px-3 text-left transition-colors hover:bg-[#DFE2DC]"
        >
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#161A1D]">
              <Terminal className="h-3.5 w-3.5 text-[#1E4D7B]" />
              <span>AnTT kernel console</span>
            </span>
            {isVerifying ? (
              <span className="flex items-center gap-2">
                <CaliperNotch status="running" />
                <ElapsedTicker running={true} />
              </span>
            ) : verifyResult ? (
              <span className="flex items-center gap-3">
                <CaliperNotch status={verifyResult.status} exitCode={verifyResult.exitCode} />
                <CaliperNotch
                  status={verifyResult.sync.status}
                  label={
                    verifyResult.sync.status === "synced"
                      ? "Source synced"
                      : `${verifyResult.sync.mismatches.length} drift`
                  }
                />
                <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
                  {verifyResult.durationMs}ms
                </span>
                <span className="hidden font-mono text-[10.5px] text-[#525B62] md:inline">
                  rt:{verifyResult.rtSha256.slice(0, 8)} / antt:{verifyResult.anttSha256.slice(0, 8)}
                </span>
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#525B62]">
                Press ⌘↵ or Check crate to run live kernel check
              </span>
            )}
          </div>
          {consoleOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#525B62]" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-[#525B62]" />
          )}
        </button>

        {consoleOpen && (
          <div className="max-h-[190px] overflow-y-auto border-t border-[#C7CDC5] bg-[#F5F6F3] p-3 font-mono text-[11.5px] leading-[1.55]">
            {isVerifying ? (
              <div className="text-[#1E4D7B]">
                $ antt check --no-cache src/Lib.antt (elaborating cubical terms and checking kernel proof obligations...)
              </div>
            ) : verifyResult ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECE8] pb-1.5 text-[11px] text-[#525B62]">
                  <span>$ {verifyResult.command}</span>
                  <span className="tabular-nums">
                    {verifyResult.theoremCount} theorems / {verifyResult.durationMs}ms / audit{" "}
                    {verifyResult.auditId}
                  </span>
                </div>
                {verifyResult.sync.status === "drifted" && (
                  <div className="border-l-[3px] border-[#A82E26] bg-[#F2DFDD]/65 p-2 text-[#A82E26]">
                    <div className="font-semibold">
                      Source/spec drift detected ({verifyResult.sync.mismatches.length} issue
                      {verifyResult.sync.mismatches.length === 1 ? "" : "s"}): standalone AnTT
                      proof does not establish equivalence with current src/lib.rt.
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[#161A1D]">
                      {verifyResult.sync.mismatches.map((m, idx) => (
                        <li key={`${m.symbol}-${idx}`}>
                          <span className="font-semibold">{m.symbol}</span>: {m.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {verifyResult.stdout.trim() && (
                  <pre className="m-0 whitespace-pre-wrap text-[#1D6342]">
                    {verifyResult.stdout.trim()}
                  </pre>
                )}
                {verifyResult.stderr.trim() && (
                  <pre
                    className={clsx(
                      "m-0 whitespace-pre-wrap",
                      verifyResult.exitCode === 0 ? "text-[#525B62]" : "text-[#A82E26]"
                    )}
                  >
                    {verifyResult.stderr.trim()}
                  </pre>
                )}
                {!verifyResult.stdout.trim() && !verifyResult.stderr.trim() && (
                  <div className="text-[#1D6342]">
                    Kernel accepted all declarations with exit code 0.
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[#525B62]">
                No live check run yet in this session for <span className="text-[#161A1D]">{kernel.crateName}</span>.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
