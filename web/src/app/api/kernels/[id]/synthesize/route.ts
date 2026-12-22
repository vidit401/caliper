import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditEntry } from "@/lib/audit-store";
import { runAnttCheck, sha256Hex } from "@/lib/antt-runner";
import {
  applyParametersToKernel,
  getKernelDetail,
  getKernelDir,
  isValidKernelId,
  readKernelMeta,
} from "@/lib/kernel-store";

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

  let body: z.infer<typeof SynthSchema>;
  try {
    body = SynthSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid synthesis payload" },
      { status: 400 }
    );
  }

  const meta = readKernelMeta(id);
  const values: Record<string, number> = {};
  if (body.reset) {
    for (const p of meta.parameters) {
      values[p.key] = p.defaultValue;
    }
  } else if (body.parameters) {
    Object.assign(values, body.parameters);
  }

  const { rtContent, anttContent } = applyParametersToKernel(id, values);
  const verifyDir = path.join(getKernelDir(id), "verify");
  const run = await runAnttCheck(verifyDir, { noCache: true });
  const digest = sha256Hex(`${rtContent}\n---\n${anttContent}`);

  const audit = appendAuditEntry({
    action: body.reset ? "reset" : "synthesize",
    kernelId: meta.id,
    kernelName: meta.name,
    status: run.status,
    exitCode: run.raw.exitCode,
    durationMs: run.raw.durationMs,
    sha256: digest,
    detail: `${body.reset ? "Reset defaults" : "Synthesized policy params"} (${meta.clauses.length} theorems checked)`,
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
      theoremCount: meta.clauses.length,
      diagnostics: run.diagnostics,
      checkedAt: new Date().toISOString(),
      auditId: audit.id,
    },
  });
}
