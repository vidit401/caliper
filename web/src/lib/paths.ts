import path from "node:path";
import fs from "node:fs";

function resolveProjectRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "kernels"))) {
    return cwd;
  }
  return path.resolve(cwd, "..");
}

export const PROJECT_ROOT = resolveProjectRoot();
export const KERNELS_DIR = path.join(PROJECT_ROOT, "kernels");
export const DATA_DIR = path.join(PROJECT_ROOT, "data");
export const AUDIT_FILE = path.join(DATA_DIR, "audit-ledger.json");
export const ANTT_ROOT = path.join(PROJECT_ROOT, "toolchain", "rattle-upstream", "antt");
export const ANTT_LIB_STD = process.env.CALIPER_ANTT_STD || path.join(ANTT_ROOT, "lib");
export const ANTT_LIB_NATIVE =
  process.env.CALIPER_ANTT_NATIVE || path.join(ANTT_ROOT, "lib", "native");

export function resolveAnttBinary(): string {
  if (process.env.CALIPER_ANTT_BIN) {
    return process.env.CALIPER_ANTT_BIN;
  }
  const releaseBin = path.join(ANTT_ROOT, "target", "release", "antt");
  if (fs.existsSync(releaseBin)) return releaseBin;
  return path.join(ANTT_ROOT, "target", "debug", "antt");
}
