import { NextResponse } from "next/server";
import { getKernelDetail, isValidKernelId } from "@/lib/kernel-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidKernelId(id)) {
    return NextResponse.json({ error: `Kernel '${id}' not found` }, { status: 404 });
  }
  const detail = getKernelDetail(id);
  return NextResponse.json(detail);
}
