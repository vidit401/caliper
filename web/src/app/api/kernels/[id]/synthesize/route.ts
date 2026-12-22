import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditEntry } from "@/lib/audit-store";
import { runAnttCheck, sha256Hex } from "@/lib/antt-runner";
import {
  ParameterSyncError,
  applyParametersToKernel,
  getKernelDetail,
  getKernelDir,
  isValidKernelId,
  readKernelMeta,
  withKernelLock,
} from "@/lib/kernel-store";
import { runNativeRattleVerify } from "@/lib/rattle-runner";
import { analyzeSourceSpecSync } from "@/lib/rt-sync-checker";
import { checkPayloadSize, checkWriteGuard } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SynthSchema = z.object({
  parameters: z.record(z.string(), z.number().finite().nonnegative()).optional(),
  reset: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  const guard = checkWriteGuard(req);
  if (guard) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  let body: z.infer<typeof SynthSchema>;
  try {
    const raw = await req.text();
    const sizeErr = checkPayloadSize(raw);
    if (sizeErr) {
      return NextResponse.json({ error: sizeErr.error }, { status: sizeErr.status });
    }
    body = SynthSchema.parse(JSON.parse(raw));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid synthesis payload" },
      { status: 400 }
    );
  }

  return withKernelLock(id, async () => {
    const meta = readKernelMeta(id);
    const values: Record<string, number> = {};
    if (body.reset) {
      for (const p of meta.parameters) {
        values[p.key] = p.defaultValue;
      }
    } else if (body.parameters) {
      Object.assign(values, body.parameters);
    }

    let rtContent: string;
    let anttContent: string;
    try {
      const updated = applyParametersToKernel(id, values);
      rtContent = updated.rtContent;
      anttContent = updated.anttContent;
    } catch (err) {
      if (err instanceof ParameterSyncError) {
        return NextResponse.json({ error: err.message }, { status: 422 });
      }
      throw err;
    }

    const kernelDir = getKernelDir(id);
    const verifyDir = path.join(kernelDir, "verify");
    const sync = analyzeSourceSpecSync(rtContent, anttContent);
    const run = await runAnttCheck(verifyDir, { noCache: true });
    const nativeVerification = await runNativeRattleVerify(kernelDir, meta.crateName);
    const digest = sha256Hex(`${rtContent}\n---\n${anttContent}`);

    const audit = appendAuditEntry({
      action: body.reset ? "reset" : "synthesize",
      kernelId: meta.id,
      kernelName: meta.name,
      status: run.status,
      exitCode: run.raw.exitCode,
      durationMs: run.raw.durationMs,
      sha256: digest,
      rtSha256: sync.rtSha256,
      anttSha256: sync.anttSha256,
      syncStatus: sync.status,
      detail: `${body.reset ? "Reset defaults" : "Synthesized policy params"} (${meta.clauses.length} theorems, ${sync.status})`,
    });

    const detail = getKernelDetail(id);
    return NextResponse.json({
      kernel: detail,
      verification: {
        kernelId: meta.id,
        status: run.status,
        exitCode: run.raw.exitCode,
        durationMs: run.raw.durationMs,
        command: run.command,
        stdout: run.raw.stdout,
        stderr: run.raw.stderr,
        sha256: digest,
        rtSha256: sync.rtSha256,
        anttSha256: sync.anttSha256,
        theoremCount: meta.clauses.length,
        diagnostics: run.diagnostics,
        sync,
        nativeVerification,
        checkedAt: new Date().toISOString(),
        auditId: audit.id,
      },
    });
  });
}
