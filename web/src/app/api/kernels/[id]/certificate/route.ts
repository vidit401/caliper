import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { appendAuditEntry } from "@/lib/audit-store";
import { runAnttStandalone, runAnttType, sha256Hex } from "@/lib/antt-runner";
import { getKernelDir, isValidKernelId, readKernelMeta } from "@/lib/kernel-store";
import { analyzeSourceSpecSync } from "@/lib/rt-sync-checker";
import type { CertificateResult } from "@/types/caliper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  const meta = readKernelMeta(id);
  const url = new URL(req.url);
  const theorem = url.searchParams.get("theorem") || meta.clauses[0]?.theorem;

  if (!theorem || !/^[A-Za-z0-9_.-]+$/.test(theorem)) {
    return NextResponse.json({ error: "Invalid theorem parameter" }, { status: 400 });
  }

  const kernelDir = getKernelDir(id);
  const verifyDir = path.join(kernelDir, "verify");
  const rtContent = fs.readFileSync(path.join(kernelDir, "src/lib.rt"), "utf8");
  const anttContent = fs.readFileSync(path.join(verifyDir, "src/Lib.antt"), "utf8");
  const sync = analyzeSourceSpecSync(rtContent, anttContent);

  const [standalone, typeRes] = await Promise.all([
    runAnttStandalone(verifyDir, theorem),
    runAnttType(verifyDir, theorem),
  ]);

  const digest = sha256Hex(standalone.stdout || standalone.stderr);
  const generatedAt = new Date().toISOString();

  const audit = appendAuditEntry({
    action: "certificate",
    kernelId: meta.id,
    kernelName: meta.name,
    status: standalone.exitCode === 0 ? "accepted" : "error",
    exitCode: standalone.exitCode,
    durationMs: standalone.durationMs,
    sha256: digest,
    rtSha256: sync.rtSha256,
    anttSha256: sync.anttSha256,
    syncStatus: sync.status,
    detail: `Extracted standalone certificate for ${theorem} (${sync.status})`,
  });

  const result: CertificateResult = {
    kernelId: meta.id,
    theorem,
    exitCode: standalone.exitCode,
    durationMs: standalone.durationMs,
    sha256: digest,
    rtSha256: sync.rtSha256,
    anttSha256: sync.anttSha256,
    syncStatus: sync.status,
    standaloneTerm: standalone.stdout,
    typeSignature: typeRes.stdout.trim(),
    stderr: standalone.stderr.trim(),
    generatedAt,
    auditId: audit.id,
  };

  return NextResponse.json(result);
}
