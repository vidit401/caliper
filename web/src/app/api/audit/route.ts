import { NextResponse } from "next/server";
import { readAuditLedger } from "@/lib/audit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const entries = readAuditLedger();
  return NextResponse.json({ entries });
}
