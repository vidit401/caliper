import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { AUDIT_FILE, DATA_DIR } from "./paths";
import type { AuditEntry, KernelLastVerdict, VerdictStatus } from "@/types/caliper";

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readAuditLedger(): AuditEntry[] {
  ensureDataDir();
  if (!fs.existsSync(AUDIT_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(AUDIT_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendAuditEntry(
  entry: Omit<AuditEntry, "id" | "timestamp">
): AuditEntry {
  ensureDataDir();
  const full: AuditEntry = {
    ...entry,
    id: `aud_${crypto.randomBytes(6).toString("hex")}`,
    timestamp: new Date().toISOString(),
  };
  const existing = readAuditLedger();
  const next = [full, ...existing].slice(0, 500);
  const tmpPath = path.join(DATA_DIR, `.audit-ledger.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpPath, AUDIT_FILE);
  return full;
}

export function getLatestVerdictsByKernel(): Record<string, KernelLastVerdict> {
  const entries = readAuditLedger();
  const map: Record<string, KernelLastVerdict> = {};
  for (const entry of entries) {
    if (
      (entry.action === "verify" || entry.action === "synthesize" || entry.action === "reset") &&
      !map[entry.kernelId]
    ) {
      const status = entry.status as VerdictStatus;
      const theoremMatch = entry.detail.match(/(\d+)\s+theorems?/i);
      map[entry.kernelId] = {
        status,
        exitCode: entry.exitCode,
        durationMs: entry.durationMs,
        checkedAt: entry.timestamp,
        sha256: entry.sha256,
        rtSha256: entry.rtSha256,
        anttSha256: entry.anttSha256,
        stale: false,
        theoremCount: theoremMatch ? Number(theoremMatch[1]) : 6,
      };
    }
  }
  return map;
}
