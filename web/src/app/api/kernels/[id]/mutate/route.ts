import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditEntry } from "@/lib/audit-store";
import {
  extractCounterexampleLines,
  runAnttCheckOnBuffer,
  sha256Hex,
} from "@/lib/antt-runner";
import { getKernelDir, isValidKernelId, readKernelMeta } from "@/lib/kernel-store";
import type { MutationResult } from "@/types/caliper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MutateSchema = z.object({
  mutationId: z.string().min(1),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  let body: z.infer<typeof MutateSchema>;
  try {
    body = MutateSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid mutation request" },
      { status: 400 }
    );
  }

  const meta = readKernelMeta(id);
  const mutation = meta.mutations.find((m) => m.id === body.mutationId);
  if (!mutation) {
    return NextResponse.json({ error: `Unknown mutation '${body.mutationId}'` }, { status: 404 });
  }

  const kernelDir = getKernelDir(id);
  const baseLib = fs.readFileSync(path.join(kernelDir, "verify/src/Lib.antt"), "utf8");

  let mutated: string;
  if (baseLib.includes(mutation.find)) {
    mutated = baseLib.replace(mutation.find, mutation.replace);
  } else {
    const constMatch = mutation.find.match(/^([A-Z0-9_]+)\s*=\s*\d+$/);
    const constRe = constMatch ? new RegExp(`^${constMatch[1]}\\s*=\\s*\\d+`, "m") : null;
    if (constRe && constRe.test(baseLib)) {
      mutated = baseLib.replace(constRe, mutation.replace);
    } else {
      return NextResponse.json(
        {
          error: `Mutation target snippet not found in current Lib.antt (reset parameters to defaults before injecting fault).`,
        },
        { status: 409 }
      );
    }
  }
  const run = await runAnttCheckOnBuffer(meta.crateName, mutated);
  const caught = run.raw.exitCode !== 0;
  const counterexampleLines = extractCounterexampleLines(run.raw.stdout, run.raw.stderr);

  const audit = appendAuditEntry({
    action: "mutate",
    kernelId: meta.id,
    kernelName: meta.name,
    status: caught ? "caught" : "escaped",
    exitCode: run.raw.exitCode,
    durationMs: run.raw.durationMs,
    sha256: sha256Hex(mutated),
    detail: `Fault '${mutation.id}' targeting ${mutation.targetTheorem}: ${
      caught ? "refused by AnTT" : "escaped contract"
    }`,
  });

  const result: MutationResult = {
    kernelId: meta.id,
    mutationId: mutation.id,
    mutationName: mutation.name,
    targetTheorem: mutation.targetTheorem,
    caughtByKernel: caught,
    exitCode: run.raw.exitCode,
    durationMs: run.raw.durationMs,
    stdout: run.raw.stdout,
    stderr: run.raw.stderr,
    counterexampleLines,
    auditId: audit.id,
  };

  return NextResponse.json(result);
}
