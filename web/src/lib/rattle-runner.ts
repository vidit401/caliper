import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { PROJECT_ROOT } from "./paths";
import type { NativeVerifyOutput } from "@/types/caliper";

const execFileAsync = promisify(execFile);

export interface NativeRattleCapability {
  available: boolean;
  bazelBin: string | null;
  rattleBin: string | null;
  reason: string;
}

function findExecutableOnPath(cmd: string): string | null {
  const pathEnv = process.env.PATH ?? "";
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, cmd);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function detectNativeRattleCapability(): NativeRattleCapability {
  if (process.platform !== "linux" || process.arch !== "x64") {
    return {
      available: false,
      bazelBin: null,
      rattleBin: null,
      reason: `Host is ${process.platform}/${process.arch}; native Rattle MIR-to-x86-64 verification requires x86_64 Linux.`,
    };
  }

  const rattleBin =
    process.env.CALIPER_RATTLE_BIN ||
    path.join(PROJECT_ROOT, "toolchain", "rattle-upstream", "rattle", "build", "rattle");
  const bazelBin = findExecutableOnPath("bazel") || findExecutableOnPath("bazelisk");

  if (!fs.existsSync(rattleBin)) {
    return {
      available: false,
      bazelBin,
      rattleBin: null,
      reason: `Bootstrapped rattle compiler not found at ${rattleBin}.`,
    };
  }

  if (!bazelBin) {
    return {
      available: false,
      bazelBin: null,
      rattleBin,
      reason: "Bazel/Bazelisk is not installed on PATH.",
    };
  }

  return {
    available: true,
    bazelBin,
    rattleBin,
    reason: "Native x86-64 Linux Rattle compiler and Bazel detected.",
  };
}

export async function runNativeRattleVerify(
  kernelDir: string,
  crateName: string
): Promise<NativeVerifyOutput> {
  const cap = detectNativeRattleCapability();
  if (!cap.available || !cap.bazelBin) {
    return {
      status: "unavailable",
      exitCode: null,
      durationMs: 0,
      command: null,
      message: cap.reason,
      stdout: "",
      stderr: "",
    };
  }

  const args = ["build", `//:${crateName}`];
  const started = performance.now();
  try {
    const { stdout, stderr } = await execFileAsync(cap.bazelBin, args, {
      cwd: kernelDir,
      timeout: 180_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return {
      status: "verified",
      exitCode: 0,
      durationMs: Math.round(performance.now() - started),
      command: `bazel ${args.join(" ")}`,
      message: "Native Rattle MIR-to-x86-64 verification passed.",
      stdout,
      stderr,
    };
  } catch (err: unknown) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; message?: string };
    return {
      status: "failed",
      exitCode: typeof e.code === "number" ? e.code : 1,
      durationMs: Math.round(performance.now() - started),
      command: `bazel ${args.join(" ")}`,
      message: "Native Rattle verification failed.",
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "Native Bazel verification error",
    };
  }
}
