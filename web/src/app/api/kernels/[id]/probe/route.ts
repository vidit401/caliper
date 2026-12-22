import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runAnttType } from "@/lib/antt-runner";
import { getKernelDir, isValidKernelId } from "@/lib/kernel-store";
import type { ProbeResult } from "@/types/caliper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ProbeSchema = z.object({
  symbol: z.string().min(1).max(120).regex(/^[A-Za-z0-9_.-]+$/),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }

  let body: z.infer<typeof ProbeSchema>;
  try {
    body = ProbeSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid probe symbol" },
      { status: 400 }
    );
  }

  const verifyDir = path.join(getKernelDir(id), "verify");
  const raw = await runAnttType(verifyDir, body.symbol);

  const result: ProbeResult = {
    kernelId: id,
    symbol: body.symbol,
    exitCode: raw.exitCode,
    durationMs: raw.durationMs,
    typeOutput: raw.stdout.trim(),
    stderr: raw.stderr.trim(),
  };

  return NextResponse.json(result);
}
