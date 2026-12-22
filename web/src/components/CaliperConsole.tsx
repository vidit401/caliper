"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import { useCaliperWorkspace, type WorkspaceView } from "@/hooks/useCaliperWorkspace";
import { TopInstrumentRail } from "@/components/shell/TopInstrumentRail";
import { CrateRegistryRail } from "@/components/shell/CrateRegistryRail";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { LinkedCodeWorkbench } from "@/components/workbench/LinkedCodeWorkbench";
import { ContractInspectorRail } from "@/components/workbench/ContractInspectorRail";
import { SymbolicEvaluatorView } from "@/components/views/SymbolicEvaluatorView";
import { MutationRefuterView } from "@/components/views/MutationRefuterView";
import { CertificatePipelineView } from "@/components/views/CertificatePipelineView";
import { AuditLedgerView } from "@/components/views/AuditLedgerView";
import type { AuditEntry, KernelDetail, KernelSummary, ToolchainInfo } from "@/types/caliper";

interface CaliperConsoleProps {
  initialKernels: KernelSummary[];
  initialToolchain: ToolchainInfo;
  initialKernel: KernelDetail | null;
  initialAudit: AuditEntry[];
}

const VIEW_TABS: Array<{ id: WorkspaceView; label: string }> = [
  { id: "workbench", label: "Workbench" },
  { id: "evaluator", label: "Evaluator" },
  { id: "mutations", label: "Mutations" },
  { id: "certificate", label: "Certificate" },
  { id: "audit", label: "Audit ledger" },
];

export function CaliperConsole({
  initialKernels,
  initialToolchain,
  initialKernel,
  initialAudit,
}: CaliperConsoleProps) {
  const ws = useCaliperWorkspace({
    kernels: initialKernels,
    toolchain: initialToolchain,
    initialKernel,
    initialAudit,
  });

  const activeVerify = ws.activeKernel ? ws.verifyResults[ws.activeKernel.id] : undefined;
  const isActiveVerifying = ws.activeKernel ? Boolean(ws.verifyingIds[ws.activeKernel.id]) : false;

  const verifiedCount = ws.kernels.filter((k) => {
    const live = ws.verifyResults[k.id];
    const status = live?.status ?? k.lastVerdict?.status;
    const sync = live?.sync.status ?? k.syncStatus;
    const stale = !live && Boolean(k.lastVerdict?.stale);
    return status === "accepted" && sync === "synced" && !stale;
  }).length;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <TopInstrumentRail
        toolchain={ws.toolchain}
        activeKernel={ws.activeKernel}
        activeVerify={activeVerify}
        isActiveVerifying={isActiveVerifying}
        isVerifyingAll={ws.isVerifyingAll}
        verifyAllProgress={ws.verifyAllProgress}
        verifiedCount={verifiedCount}
        totalKernels={ws.kernels.length}
        onVerifyActive={() =>
          ws.activeKernel &&
          void ws.verifyKernel(ws.activeKernel.id, { useBuffer: ws.bufferDirty })
        }
        onVerifyAll={() => void ws.verifyAllKernels()}
        onOpenCommand={() => ws.setCommandOpen(true)}
        onToggleMobileRegistry={() => ws.setMobileRegistryOpen((v) => !v)}
        onToggleMobileInspector={() => ws.setMobileInspectorOpen((v) => !v)}
      />

      {ws.errorBanner && (
        <div className="flex items-center justify-between border-b border-[#A82E26] bg-[#F2DFDD] px-3 py-1.5 font-mono text-[11.5px] text-[#A82E26]">
          <span>{ws.errorBanner}</span>
          <button
            type="button"
            onClick={() => ws.setErrorBanner(null)}
            className="cursor-pointer p-0.5 text-[#A82E26]"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop left rail */}
        <div className="hidden h-full lg:flex">
          <CrateRegistryRail
            kernels={ws.kernels}
            activeKernel={ws.activeKernel}
            activeView={ws.activeView}
            selectedLeftFile={ws.selectedLeftFile}
            verifyResults={ws.verifyResults}
            verifyingIds={ws.verifyingIds}
            onSelectKernel={(id) => void ws.selectKernel(id)}
            onSelectView={ws.setActiveView}
            onSelectLeftFile={ws.setSelectedLeftFile}
          />
        </div>

        {/* Mobile left drawer */}
        {ws.mobileRegistryOpen && (
          <div
            className="fixed inset-0 z-40 flex bg-[#161A1D]/30 lg:hidden"
            onClick={() => ws.setMobileRegistryOpen(false)}
          >
            <div className="h-full" onClick={(e) => e.stopPropagation()}>
              <CrateRegistryRail
                kernels={ws.kernels}
                activeKernel={ws.activeKernel}
                activeView={ws.activeView}
                selectedLeftFile={ws.selectedLeftFile}
                verifyResults={ws.verifyResults}
                verifyingIds={ws.verifyingIds}
                onSelectKernel={(id) => void ws.selectKernel(id)}
                onSelectView={(v) => {
                  ws.setActiveView(v);
                  ws.setMobileRegistryOpen(false);
                }}
                onSelectLeftFile={ws.setSelectedLeftFile}
              />
            </div>
          </div>
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#EAECE8]/55">
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3">
            <div className="flex h-full items-stretch gap-0 overflow-x-auto">
              {VIEW_TABS.map((tab) => {
                const isActive = ws.activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => ws.setActiveView(tab.id)}
                    className={clsx(
                      "relative flex cursor-pointer items-center whitespace-nowrap px-3 text-[12px] font-medium transition-colors",
                      isActive
                        ? "bg-[#F5F6F3] text-[#1E4D7B]"
                        : "text-[#525B62] hover:bg-[#DFE2DC]/75 hover:text-[#161A1D]"
                    )}
                  >
                    {isActive && (
                      <span
                        className="absolute inset-x-0 top-0 h-[2px] bg-[#1E4D7B]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {ws.activeKernel && (
              <div className="hidden items-center gap-3 font-mono text-[11px] text-[#525B62] tabular-nums md:flex">
                <span>{ws.activeKernel.clauseCount} obligations</span>
                <span>{ws.activeKernel.mutationCount} faults</span>
                <span>{ws.activeKernel.parameterCount} params</span>
              </div>
            )}
          </div>

          {/* Active surface body */}
          {ws.activeKernel ? (
            <>
              {ws.activeView === "workbench" && (
                <LinkedCodeWorkbench
                  kernel={ws.activeKernel}
                  selectedLeftFile={ws.selectedLeftFile}
                  activeClauseId={ws.activeClauseId}
                  rtBuffer={ws.rtBuffer}
                  anttBuffer={ws.anttBuffer}
                  bufferDirty={ws.bufferDirty}
                  verifyResult={activeVerify}
                  isVerifying={isActiveVerifying}
                  readOnlyMode={ws.toolchain.readOnlyMode}
                  consoleOpen={ws.consoleOpen}
                  onSelectLeftFile={ws.setSelectedLeftFile}
                  onSelectClause={ws.setActiveClauseId}
                  onChangeRt={ws.setRtBuffer}
                  onChangeAntt={ws.setAnttBuffer}
                  onRevertBuffers={ws.resetBuffersToDisk}
                  onVerify={(opts) =>
                    ws.activeKernel && void ws.verifyKernel(ws.activeKernel.id, opts)
                  }
                  onProbeSymbol={(sym) => void ws.probeSymbol(sym)}
                  onToggleConsole={() => ws.setConsoleOpen((o) => !o)}
                />
              )}

              {ws.activeView === "evaluator" && (
                <SymbolicEvaluatorView
                  key={ws.activeKernel.id}
                  kernel={ws.activeKernel}
                  evalResult={ws.evalResult}
                  isEvaluating={ws.isEvaluating}
                  onEvaluate={(inputs) => void ws.evaluateInputs(inputs)}
                />
              )}

              {ws.activeView === "mutations" && (
                <MutationRefuterView
                  kernel={ws.activeKernel}
                  mutationResults={ws.mutationResults}
                  runningMutationId={ws.runningMutationId}
                  onRunMutation={(id) => void ws.runMutation(id)}
                  onRunAllMutations={() => void ws.runAllMutationsForActive()}
                />
              )}

              {ws.activeView === "certificate" && (
                <CertificatePipelineView
                  key={ws.activeKernel.id}
                  kernel={ws.activeKernel}
                  certificate={ws.certificate}
                  isLoadingCertificate={ws.isLoadingCertificate}
                  onLoadCertificate={(thm) => void ws.loadCertificate(thm)}
                />
              )}

              {ws.activeView === "audit" && <AuditLedgerView entries={ws.auditEntries} />}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 font-mono text-[12px] text-[#525B62]">
              No Rattle crates found under kernels/.
            </div>
          )}
        </main>

        {/* Desktop right inspector rail */}
        {ws.activeKernel && (
          <div className="hidden h-full xl:flex">
            <ContractInspectorRail
              key={`${ws.activeKernel.id}:${ws.activeKernel.parameters.map((p) => p.currentValue).join(",")}`}
              kernel={ws.activeKernel}
              toolchain={ws.toolchain}
              activeClauseId={ws.activeClauseId}
              verifyResult={activeVerify}
              probeResult={ws.probeResult}
              isProbing={ws.isProbing}
              isSynthesizing={ws.isSynthesizing}
              onSelectClause={(cid) => {
                ws.setActiveClauseId(cid);
                ws.setActiveView("workbench");
              }}
              onProbeSymbol={(sym) => void ws.probeSymbol(sym)}
              onSynthesize={(params, reset) => void ws.synthesizeParameters(params, reset)}
            />
          </div>
        )}

        {/* Mobile/tablet right inspector drawer */}
        {ws.mobileInspectorOpen && ws.activeKernel && (
          <div
            className="fixed inset-0 z-40 flex justify-end bg-[#161A1D]/30 xl:hidden"
            onClick={() => ws.setMobileInspectorOpen(false)}
          >
            <div className="h-full" onClick={(e) => e.stopPropagation()}>
              <ContractInspectorRail
                key={`${ws.activeKernel.id}:${ws.activeKernel.parameters.map((p) => p.currentValue).join(",")}`}
                kernel={ws.activeKernel}
                toolchain={ws.toolchain}
                activeClauseId={ws.activeClauseId}
                verifyResult={activeVerify}
                probeResult={ws.probeResult}
                isProbing={ws.isProbing}
                isSynthesizing={ws.isSynthesizing}
                onSelectClause={(cid) => {
                  ws.setActiveClauseId(cid);
                  ws.setActiveView("workbench");
                  ws.setMobileInspectorOpen(false);
                }}
                onProbeSymbol={(sym) => void ws.probeSymbol(sym)}
                onSynthesize={(params, reset) => void ws.synthesizeParameters(params, reset)}
              />
            </div>
          </div>
        )}
      </div>

      <CommandPalette
        open={ws.commandOpen}
        kernels={ws.kernels}
        activeKernel={ws.activeKernel}
        onClose={() => ws.setCommandOpen(false)}
        onSelectKernel={(id) => void ws.selectKernel(id)}
        onSelectView={ws.setActiveView}
        onVerifyActive={() =>
          ws.activeKernel &&
          void ws.verifyKernel(ws.activeKernel.id, { useBuffer: ws.bufferDirty })
        }
        onVerifyAll={() => void ws.verifyAllKernels()}
        onSelectClause={ws.setActiveClauseId}
      />
    </div>
  );
}
