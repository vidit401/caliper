import { NextResponse } from "next/server";
import { createCrateArchiveBuffer } from "@/lib/crate-bundler";
import { isValidKernelId } from "@/lib/kernel-store";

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

  const buffer = await createCrateArchiveBuffer(id);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${id}-rattle-crate.tar.gz"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "no-store",
    },
  });
}
