import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditEntry } from "@/lib/audit-store";
import { runAnttNormalForm, sha256Hex } from "@/lib/antt-runner";
import { getKernelDir, isValidKernelId, readKernelMeta } from "@/lib/kernel-store";
import type { EvaluateResult } from "@/types/caliper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EvalSchema = z.object({
  inputs: z.record(z.string(), z.number().finite().nonnegative()),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  let body: z.infer<typeof EvalSchema>;
  try {
    body = EvalSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid evaluation inputs" },
      { status: 400 }
    );
  }

  const meta = readKernelMeta(id);
  const kernelDir = getKernelDir(id);
  const baseLib = fs.readFileSync(path.join(kernelDir, "verify/src/Lib.antt"), "utf8");

  const sanitizedInputs: Record<string, number> = {};
  let primaryExpr = meta.evaluator.probeTemplate;
  let secondaryExpr = meta.evaluator.supplyTemplate;

  for (const def of meta.evaluator.inputs) {
    const rawVal = body.inputs[def.key] ?? def.defaultValue;
    const clamped = Math.max(def.min, Math.min(def.max, Math.round(rawVal)));
    sanitizedInputs[def.key] = clamped;
    const token = `{{${def.key}}}`;
    primaryExpr = primaryExpr.replaceAll(token, String(clamped));
    secondaryExpr = secondaryExpr.replaceAll(token, String(clamped));
  }

  const nf = await runAnttNormalForm(
    meta.crateName,
    baseLib,
    primaryExpr,
    meta.evaluator.probeType,
    secondaryExpr
  );

  const audit = appendAuditEntry({
    action: "evaluate",
    kernelId: meta.id,
    kernelName: meta.name,
    status: nf.exitCode === 0 ? "accepted" : "error",
    exitCode: nf.exitCode,
    durationMs: nf.durationMs,
    sha256: sha256Hex(`${primaryExpr}\n${nf.primaryNf}`),
    detail: `antt nf evaluated ${Object.entries(sanitizedInputs)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")}`,
  });

  const result: EvaluateResult = {
    kernelId: meta.id,
    inputs: sanitizedInputs,
    primaryExpr,
    primaryNormalForm: nf.primaryNf,
    secondaryExpr,
    secondaryNormalForm: nf.secondaryNf,
    durationMs: nf.durationMs,
    exitCode: nf.exitCode,
    stderr: nf.stderr,
    auditId: audit.id,
  };

  return NextResponse.json(result);
}
