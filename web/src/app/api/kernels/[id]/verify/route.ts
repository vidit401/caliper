import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditEntry } from "@/lib/audit-store";
import { runAnttCheck, runAnttCheckOnBuffer, sha256Hex } from "@/lib/antt-runner";
import {
  getKernelDir,
  isValidKernelId,
  readKernelMeta,
  writeKernelSources,
} from "@/lib/kernel-store";
import type { VerifyResult } from "@/types/caliper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VerifyBodySchema = z.object({
  anttContent: z.string().optional(),
  rtContent: z.string().optional(),
  allowHoles: z.boolean().optional(),
  save: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  let parsedBody: z.infer<typeof VerifyBodySchema> = {};
  try {
    const raw = await req.text();
    if (raw.trim()) {
      parsedBody = VerifyBodySchema.parse(JSON.parse(raw));
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid request payload" },
      { status: 400 }
    );
  }

  const meta = readKernelMeta(id);
  const kernelDir = getKernelDir(id);
  const verifyDir = path.join(kernelDir, "verify");

  if (parsedBody.save && (parsedBody.rtContent !== undefined || parsedBody.anttContent !== undefined)) {
    writeKernelSources(id, {
      rtContent: parsedBody.rtContent,
      anttContent: parsedBody.anttContent,
    });
  }

  const rtOnDisk = parsedBody.rtContent ?? fs.readFileSync(path.join(kernelDir, "src/lib.rt"), "utf8");
  const anttToCheck =
    parsedBody.anttContent ?? fs.readFileSync(path.join(verifyDir, "src/Lib.antt"), "utf8");

  const run =
    parsedBody.anttContent !== undefined && !parsedBody.save
      ? await runAnttCheckOnBuffer(meta.crateName, parsedBody.anttContent, {
          allowHoles: parsedBody.allowHoles,
        })
      : await runAnttCheck(verifyDir, {
          allowHoles: parsedBody.allowHoles,
          noCache: true,
        });

  const digest = sha256Hex(`${rtOnDisk}\n---\n${anttToCheck}`);
  const checkedAt = new Date().toISOString();

  const audit = appendAuditEntry({
    action: "verify",
    kernelId: meta.id,
    kernelName: meta.name,
    status: run.status,
    exitCode: run.raw.exitCode,
    durationMs: run.raw.durationMs,
    sha256: digest,
    detail: `${meta.clauses.length} theorems checked via ${run.command}`,
  });

  const response: VerifyResult = {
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
    checkedAt,
    auditId: audit.id,
  };

  return NextResponse.json(response);
}
