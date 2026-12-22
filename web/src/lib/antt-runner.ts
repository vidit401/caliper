import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { ANTT_LIB_NATIVE, ANTT_LIB_STD, resolveAnttBinary } from "./paths";
import { detectNativeRattleCapability } from "./rattle-runner";
import { getConfiguredApiToken, isReadOnlyMode } from "./security";
import type { ToolchainInfo, VerdictStatus, VerifyDiagnostic } from "@/types/caliper";

const execFileAsync = promisify(execFile);
const ANTT_TIMEOUT_MS = 45_000;

export interface RawExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export function sha256Hex(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

async function execAntt(args: string[], cwd: string): Promise<RawExecResult> {
  const bin = resolveAnttBinary();
  if (!fs.existsSync(bin)) {
    return {
      exitCode: 127,
      stdout: "",
      stderr: `AnTT binary not found at ${bin}. Build with: cargo build -p antt --config tools/cfg/any-unix.toml`,
      durationMs: 0,
    };
  }
  const started = performance.now();
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      cwd,
      timeout: ANTT_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: "1" },
    });
    return {
      exitCode: 0,
      stdout,
      stderr,
      durationMs: Math.round(performance.now() - started),
    };
  } catch (err: unknown) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; message?: string };
    const exitCode = typeof e.code === "number" ? e.code : 1;
    return {
      exitCode,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "AnTT execution failed",
      durationMs: Math.round(performance.now() - started),
    };
  }
}

export async function getToolchainInfo(): Promise<ToolchainInfo> {
  const bin = resolveAnttBinary();
  const available = fs.existsSync(bin);
  const nativeCap = detectNativeRattleCapability();
  let version = "unavailable";
  if (available) {
    const res = await execAntt(["--version"], os.tmpdir());
    const raw = `${res.stdout} ${res.stderr}`.trim();
    version = raw.split("\n")[0]?.trim() || "antt 0.1.0-preview (local native build)";
  }
  return {
    anttAvailable: available,
    anttPath: bin,
    anttVersion: version,
    nativeRattleAvailable: nativeCap.available,
    nativeRattleReason: nativeCap.reason,
    readOnlyMode: isReadOnlyMode(),
    authEnabled: getConfiguredApiToken() !== null,
    hostArch: process.arch,
    hostPlatform: process.platform,
    rattleTarget: "x86_64-linux",
    stdLibReady: fs.existsSync(path.join(ANTT_LIB_STD, "antt-project.json")),
    nativeLibReady: fs.existsSync(path.join(ANTT_LIB_NATIVE, "antt-project.json")),
  };
}

export function mapExitToVerdict(exitCode: number, combinedOutput: string): VerdictStatus {
  if (exitCode === 0) {
    if (/\bhole\b|\?[a-zA-Z_]/i.test(combinedOutput) && /open goal|unsolved/i.test(combinedOutput)) {
      return "holes";
    }
    return "accepted";
  }
  if (exitCode === 1) return "refused";
  if (exitCode === 3) return "limit";
  return "error";
}

export function parseAnttDiagnostics(stdout: string, stderr: string): VerifyDiagnostic[] {
  const combined = [stdout, stderr].filter(Boolean).join("\n");
  const lines = combined.split("\n").map((l) => l.trimEnd()).filter(Boolean);
  const diags: VerifyDiagnostic[] = [];
  for (const line of lines) {
    const locMatch = line.match(/:(\d+):(\d+)/);
    const isGoal = /⊢|\bgoal\b|\?\w+/i.test(line);
    const isError = /error|refused|mismatch|does not follow|counterexample|failed|Parse|Scope/i.test(line);
    if (isError || isGoal) {
      diags.push({
        severity: isGoal && !isError ? "goal" : "error",
        message: line,
        line: locMatch ? Number(locMatch[1]) : undefined,
        column: locMatch ? Number(locMatch[2]) : undefined,
      });
    }
  }
  return diags.slice(0, 60);
}

export function extractCounterexampleLines(stdout: string, stderr: string): string[] {
  const combined = [stdout, stderr].filter(Boolean).join("\n");
  return combined
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) =>
      /does not follow|counterexample|refused|mismatch|with |= \d+|error|✗|⊢|cannot prove|omega|grind/i.test(l)
    )
    .slice(0, 24);
}

export async function runAnttCheck(
  verifyDir: string,
  options?: { allowHoles?: boolean; noCache?: boolean }
): Promise<{
  raw: RawExecResult;
  status: VerdictStatus;
  diagnostics: VerifyDiagnostic[];
  command: string;
}> {
  const args = ["check"];
  if (options?.noCache !== false) args.push("--no-cache");
  if (options?.allowHoles) args.push("--allow-holes");
  args.push("src/Lib.antt");

  const raw = await execAntt(args, verifyDir);
  const combined = `${raw.stdout}\n${raw.stderr}`;
  return {
    raw,
    status: mapExitToVerdict(raw.exitCode, combined),
    diagnostics: parseAnttDiagnostics(raw.stdout, raw.stderr),
    command: `antt ${args.join(" ")}`,
  };
}

export async function runAnttCheckOnBuffer(
  crateName: string,
  bufferContent: string,
  options?: { allowHoles?: boolean }
): Promise<{
  raw: RawExecResult;
  status: VerdictStatus;
  diagnostics: VerifyDiagnostic[];
  command: string;
}> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `caliper-check-${crateName}-`));
  try {
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "antt-project.json"),
      JSON.stringify(
        {
          name: crateName,
          mounts: {
            std: ANTT_LIB_STD,
            native: ANTT_LIB_NATIVE,
          },
          "native-extensions": ["nat"],
        },
        null,
        2
      ),
      "utf8"
    );
    fs.writeFileSync(path.join(tmpDir, "src", "Lib.antt"), bufferContent, "utf8");
    return await runAnttCheck(tmpDir, { allowHoles: options?.allowHoles, noCache: true });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function runAnttType(
  verifyDir: string,
  symbol: string
): Promise<RawExecResult> {
  return execAntt(["type", "--no-cache", "src/Lib.antt", symbol], verifyDir);
}

export async function runAnttStandalone(
  verifyDir: string,
  theoremName: string
): Promise<RawExecResult> {
  return execAntt(["print", "--no-cache", "--standalone", "src/Lib.antt", theoremName], verifyDir);
}

export async function runAnttNormalForm(
  crateName: string,
  baseLibContent: string,
  primaryExpr: string,
  primaryType: string,
  secondaryExpr: string
): Promise<{
  primaryNf: string;
  secondaryNf: string;
  durationMs: number;
  exitCode: number;
  stderr: string;
}> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `caliper-nf-${crateName}-`));
  try {
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "antt-project.json"),
      JSON.stringify(
        {
          name: crateName,
          mounts: {
            std: ANTT_LIB_STD,
            native: ANTT_LIB_NATIVE,
          },
          "native-extensions": ["nat"],
        },
        null,
        2
      ),
      "utf8"
    );

    const probeContent = `${baseLibContent.trimEnd()}

-- Symbolic evaluation probe
pub caliper_eval_primary : ${primaryType}
caliper_eval_primary = ${primaryExpr}

pub caliper_eval_secondary : ℕ
caliper_eval_secondary = ${secondaryExpr}
`;
    fs.writeFileSync(path.join(tmpDir, "src", "Lib.antt"), probeContent, "utf8");

    const started = performance.now();
    const [p1, p2] = await Promise.all([
      execAntt(["nf", "--no-cache", "src/Lib.antt", "caliper_eval_primary"], tmpDir),
      execAntt(["nf", "--no-cache", "src/Lib.antt", "caliper_eval_secondary"], tmpDir),
    ]);
    const totalMs = Math.round(performance.now() - started);
    return {
      primaryNf: p1.stdout.trim(),
      secondaryNf: p2.stdout.trim(),
      durationMs: totalMs,
      exitCode: p1.exitCode !== 0 ? p1.exitCode : p2.exitCode,
      stderr: [p1.stderr, p2.stderr].filter(Boolean).join("\n").trim(),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
