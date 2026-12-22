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

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchKernelsList(): Promise<{
  kernels: KernelSummary[];
  toolchain: ToolchainInfo;
}> {
  const res = await fetch("/api/kernels", { cache: "no-store" });
  return parseJson(res);
}

export async function fetchKernelDetail(id: string): Promise<KernelDetail> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}`, { cache: "no-store" });
  return parseJson(res);
}

export async function postVerifyKernel(
  id: string,
  payload?: {
    anttContent?: string;
    rtContent?: string;
    allowHoles?: boolean;
    save?: boolean;
  }
): Promise<VerifyResult> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  });
  return parseJson(res);
}

export async function postProbeSymbol(id: string, symbol: string): Promise<ProbeResult> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}/probe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol }),
  });
  return parseJson(res);
}

export async function postEvaluateKernel(
  id: string,
  inputs: Record<string, number>
): Promise<EvaluateResult> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputs }),
  });
  return parseJson(res);
}

export async function postMutateKernel(
  id: string,
  mutationId: string
): Promise<MutationResult> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}/mutate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mutationId }),
  });
  return parseJson(res);
}

export async function postSynthesizeKernel(
  id: string,
  payload: { parameters?: Record<string, number>; reset?: boolean }
): Promise<{ kernel: KernelDetail; verification: VerifyResult }> {
  const res = await fetch(`/api/kernels/${encodeURIComponent(id)}/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchCertificate(
  id: string,
  theorem: string
): Promise<CertificateResult> {
  const res = await fetch(
    `/api/kernels/${encodeURIComponent(id)}/certificate?theorem=${encodeURIComponent(theorem)}`,
    { cache: "no-store" }
  );
  return parseJson(res);
}

export async function fetchAuditLedger(): Promise<{ entries: AuditEntry[] }> {
  const res = await fetch("/api/audit", { cache: "no-store" });
  return parseJson(res);
}

export function getExportUrl(id: string): string {
  return `/api/kernels/${encodeURIComponent(id)}/export`;
}
