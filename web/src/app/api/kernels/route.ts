import { NextResponse } from "next/server";
import { listKernelSummaries } from "@/lib/kernel-store";
import { getToolchainInfo } from "@/lib/antt-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [kernels, toolchain] = await Promise.all([
    Promise.resolve(listKernelSummaries()),
    getToolchainInfo(),
  ]);
  return NextResponse.json({ kernels, toolchain });
}
