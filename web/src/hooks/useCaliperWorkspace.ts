"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchAuditLedger,
  fetchCertificate,
  fetchKernelDetail,
  fetchKernelsList,
  postEvaluateKernel,
  postMutateKernel,
  postProbeSymbol,
  postSynthesizeKernel,
  postVerifyKernel,
} from "@/lib/caliper.api";
import type {
  AuditEntry,
  CertificateResult,
  EvaluateResult,
  KernelDetail,
  KernelSummary,
  MutationResult,
  ProbeResult,
  ToolchainInfo,
  VerifyResult,
} from "@/types/caliper";

export type WorkspaceView =
  | "workbench"
  | "evaluator"
  | "mutations"
  | "certificate"
  | "audit";

export function useCaliperWorkspace(initialData: {
  kernels: KernelSummary[];
  toolchain: ToolchainInfo;
  initialKernel: KernelDetail | null;
  initialAudit: AuditEntry[];
}) {
  const [kernels, setKernels] = useState<KernelSummary[]>(initialData.kernels);
  const [toolchain, setToolchain] = useState<ToolchainInfo>(initialData.toolchain);
  const [activeKernel, setActiveKernel] = useState<KernelDetail | null>(initialData.initialKernel);
  const [activeView, setActiveView] = useState<WorkspaceView>("workbench");
  const [selectedLeftFile, setSelectedLeftFile] = useState<string>("src/lib.rt");
  const [activeClauseId, setActiveClauseId] = useState<string | null>(
    initialData.initialKernel?.clauses[0]?.id ?? null
  );

  const [rtBuffer, setRtBuffer] = useState<string>(
    initialData.initialKernel?.files.find((f) => f.relPath === "src/lib.rt")?.content ?? ""
  );
  const [anttBuffer, setAnttBuffer] = useState<string>(
    initialData.initialKernel?.files.find((f) => f.relPath === "verify/src/Lib.antt")?.content ?? ""
  );
  const [bufferDirty, setBufferDirty] = useState<boolean>(false);

  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyResult>>({});
  const [verifyingIds, setVerifyingIds] = useState<Record<string, boolean>>({});
  const [isVerifyingAll, setIsVerifyingAll] = useState<boolean>(false);
  const [verifyAllProgress, setVerifyAllProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [isProbing, setIsProbing] = useState<boolean>(false);

  const [evalResult, setEvalResult] = useState<EvaluateResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  const [mutationResults, setMutationResults] = useState<Record<string, MutationResult>>({});
  const [runningMutationId, setRunningMutationId] = useState<string | null>(null);

  const [certificate, setCertificate] = useState<CertificateResult | null>(null);
  const [isLoadingCertificate, setIsLoadingCertificate] = useState<boolean>(false);

  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(initialData.initialAudit);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(true);
  const [mobileRegistryOpen, setMobileRegistryOpen] = useState<boolean>(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState<boolean>(false);

  const verifyRef = useRef<() => Promise<void>>(async () => {});

  const refreshSummariesAndAudit = useCallback(async () => {
    try {
      const [listRes, auditRes] = await Promise.all([fetchKernelsList(), fetchAuditLedger()]);
      setKernels(listRes.kernels);
      setToolchain(listRes.toolchain);
      setAuditEntries(auditRes.entries);
    } catch {
      // keep existing UI state on transient poll error
    }
  }, []);

  const selectKernel = useCallback(async (id: string) => {
    setErrorBanner(null);
    setProbeResult(null);
    setEvalResult(null);
    setCertificate(null);
    try {
      const detail = await fetchKernelDetail(id);
      setActiveKernel(detail);
      setSelectedLeftFile("src/lib.rt");
      setActiveClauseId(detail.clauses[0]?.id ?? null);
      setRtBuffer(detail.files.find((f) => f.relPath === "src/lib.rt")?.content ?? "");
      setAnttBuffer(detail.files.find((f) => f.relPath === "verify/src/Lib.antt")?.content ?? "");
      setBufferDirty(false);
      setMobileRegistryOpen(false);
    } catch (e) {
      setErrorBanner(e instanceof Error ? e.message : "Failed to load kernel");
    }
  }, []);

  const verifyKernel = useCallback(
    async (
      id: string,
      opts?: {
        useBuffer?: boolean;
        allowHoles?: boolean;
        save?: boolean;
        rtContent?: string;
        anttContent?: string;
      }
    ) => {
      setErrorBanner(null);
      setVerifyingIds((prev) => ({ ...prev, [id]: true }));
      setConsoleOpen(true);
      try {
        const isCurrent = activeKernel?.id === id;
        const payload =
          opts?.rtContent !== undefined || opts?.anttContent !== undefined
            ? {
                rtContent: opts.rtContent ?? (isCurrent ? rtBuffer : undefined),
                anttContent: opts.anttContent ?? (isCurrent ? anttBuffer : undefined),
                allowHoles: opts.allowHoles,
                save: opts.save,
              }
            : opts?.useBuffer && isCurrent
              ? {
                  rtContent: rtBuffer,
                  anttContent: anttBuffer,
                  allowHoles: opts.allowHoles,
                  save: opts.save,
                }
              : { allowHoles: opts?.allowHoles };

        const result = await postVerifyKernel(id, payload);
        setVerifyResults((prev) => ({ ...prev, [id]: result }));
        if (opts?.save && isCurrent) {
          setBufferDirty(false);
          const refreshed = await fetchKernelDetail(id);
          setActiveKernel(refreshed);
        }
        await refreshSummariesAndAudit();
        return result;
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Verification run failed");
        return null;
      } finally {
        setVerifyingIds((prev) => ({ ...prev, [id]: false }));
      }
    },
    [activeKernel, anttBuffer, rtBuffer, refreshSummariesAndAudit]
  );

  const verifyAllKernels = useCallback(async () => {
    if (isVerifyingAll || kernels.length === 0) return;
    setIsVerifyingAll(true);
    setConsoleOpen(true);
    setVerifyAllProgress({ done: 0, total: kernels.length });
    try {
      let done = 0;
      for (const k of kernels) {
        await verifyKernel(k.id, { useBuffer: false });
        done += 1;
        setVerifyAllProgress({ done, total: kernels.length });
      }
    } finally {
      setIsVerifyingAll(false);
    }
  }, [isVerifyingAll, kernels, verifyKernel]);

  const probeSymbol = useCallback(
    async (symbol: string) => {
      if (!activeKernel) return;
      setIsProbing(true);
      setErrorBanner(null);
      try {
        const res = await postProbeSymbol(activeKernel.id, symbol);
        setProbeResult(res);
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Type probe failed");
      } finally {
        setIsProbing(false);
      }
    },
    [activeKernel]
  );

  const evaluateInputs = useCallback(
    async (inputs: Record<string, number>) => {
      if (!activeKernel) return;
      setIsEvaluating(true);
      setErrorBanner(null);
      try {
        const res = await postEvaluateKernel(activeKernel.id, inputs);
        setEvalResult(res);
        await refreshSummariesAndAudit();
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Symbolic evaluation failed");
      } finally {
        setIsEvaluating(false);
      }
    },
    [activeKernel, refreshSummariesAndAudit]
  );

  const runMutation = useCallback(
    async (mutationId: string) => {
      if (!activeKernel) return;
      setRunningMutationId(mutationId);
      setErrorBanner(null);
      try {
        const res = await postMutateKernel(activeKernel.id, mutationId);
        setMutationResults((prev) => ({
          ...prev,
          [`${activeKernel.id}:${mutationId}`]: res,
        }));
        await refreshSummariesAndAudit();
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Fault injection failed");
      } finally {
        setRunningMutationId(null);
      }
    },
    [activeKernel, refreshSummariesAndAudit]
  );

  const runAllMutationsForActive = useCallback(async () => {
    if (!activeKernel) return;
    for (const m of activeKernel.mutations) {
      await runMutation(m.id);
    }
  }, [activeKernel, runMutation]);

  const synthesizeParameters = useCallback(
    async (parameters: Record<string, number>, reset = false) => {
      if (!activeKernel) return;
      setIsSynthesizing(true);
      setErrorBanner(null);
      setConsoleOpen(true);
      try {
        const res = await postSynthesizeKernel(
          activeKernel.id,
          reset ? { reset: true } : { parameters }
        );
        setActiveKernel(res.kernel);
        setRtBuffer(res.kernel.files.find((f) => f.relPath === "src/lib.rt")?.content ?? "");
        setAnttBuffer(
          res.kernel.files.find((f) => f.relPath === "verify/src/Lib.antt")?.content ?? ""
        );
        setBufferDirty(false);
        setVerifyResults((prev) => ({ ...prev, [activeKernel.id]: res.verification }));
        await refreshSummariesAndAudit();
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Parameter synthesis failed");
      } finally {
        setIsSynthesizing(false);
      }
    },
    [activeKernel, refreshSummariesAndAudit]
  );

  const loadCertificate = useCallback(
    async (theorem: string) => {
      if (!activeKernel) return;
      setIsLoadingCertificate(true);
      setErrorBanner(null);
      try {
        const res = await fetchCertificate(activeKernel.id, theorem);
        setCertificate(res);
        await refreshSummariesAndAudit();
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : "Certificate extraction failed");
      } finally {
        setIsLoadingCertificate(false);
      }
    },
    [activeKernel, refreshSummariesAndAudit]
  );

  useEffect(() => {
    verifyRef.current = async () => {
      if (activeKernel) {
        await verifyKernel(activeKernel.id, { useBuffer: bufferDirty });
      }
    };
  }, [activeKernel, bufferDirty, verifyKernel]);

  // Global workstation keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if (mod && e.key === "Enter") {
        e.preventDefault();
        void verifyRef.current();
        return;
      }
      if (mod && ["1", "2", "3", "4", "5"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const target = kernels[idx];
        if (target) {
          e.preventDefault();
          void selectKernel(target.id);
        }
      }
      if (e.key === "Escape") {
        setCommandOpen(false);
        setMobileRegistryOpen(false);
        setMobileInspectorOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [kernels, selectKernel]);

  return {
    kernels,
    toolchain,
    activeKernel,
    activeView,
    setActiveView,
    selectedLeftFile,
    setSelectedLeftFile,
    activeClauseId,
    setActiveClauseId,
    rtBuffer,
    setRtBuffer: (val: string) => {
      setRtBuffer(val);
      setBufferDirty(true);
    },
    anttBuffer,
    setAnttBuffer: (val: string) => {
      setAnttBuffer(val);
      setBufferDirty(true);
    },
    bufferDirty,
    resetBuffersToDisk: () => {
      if (!activeKernel) return;
      setRtBuffer(activeKernel.files.find((f) => f.relPath === "src/lib.rt")?.content ?? "");
      setAnttBuffer(
        activeKernel.files.find((f) => f.relPath === "verify/src/Lib.antt")?.content ?? ""
      );
      setBufferDirty(false);
    },
    verifyResults,
    verifyingIds,
    isVerifyingAll,
    verifyAllProgress,
    probeResult,
    isProbing,
    evalResult,
    isEvaluating,
    mutationResults,
    runningMutationId,
    certificate,
    isLoadingCertificate,
    isSynthesizing,
    auditEntries,
    errorBanner,
    setErrorBanner,
    commandOpen,
    setCommandOpen,
    consoleOpen,
    setConsoleOpen,
    mobileRegistryOpen,
    setMobileRegistryOpen,
    mobileInspectorOpen,
    setMobileInspectorOpen,
    selectKernel,
    verifyKernel,
    verifyAllKernels,
    probeSymbol,
    evaluateInputs,
    runMutation,
    runAllMutationsForActive,
    synthesizeParameters,
    loadCertificate,
  };
}
