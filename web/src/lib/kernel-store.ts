import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { KERNELS_DIR } from "./paths";
import { getLatestVerdictsByKernel } from "./audit-store";
import { analyzeSourceSpecSync } from "./rt-sync-checker";
import type {
  CrateFileEntry,
  KernelDetail,
  KernelLastVerdict,
  KernelMeta,
  KernelSummary,
  PolicyParameter,
  UnfoldingGraphEdge,
  UnfoldingGraphNode,
} from "@/types/caliper";

const CRATE_FILE_ORDER: Array<{
  relPath: string;
  label: string;
  language: CrateFileEntry["language"];
  editable: boolean;
}> = [
  { relPath: "src/lib.rt", label: "src/lib.rt", language: "rattle", editable: true },
  { relPath: "verify/src/Lib.antt", label: "verify/src/Lib.antt", language: "antt", editable: true },
  { relPath: "specs/Lib.antt", label: "specs/Lib.antt", language: "antt", editable: false },
  { relPath: "proofs/Invariants.antt", label: "proofs/Invariants.antt", language: "antt", editable: false },
  { relPath: "proofs/Lib.antt", label: "proofs/Lib.antt", language: "antt", editable: false },
  { relPath: "BUILD.bazel", label: "BUILD.bazel", language: "bazel", editable: false },
  { relPath: "MODULE.bazel", label: "MODULE.bazel", language: "bazel", editable: false },
  { relPath: "Dockerfile.x86_64", label: "Dockerfile.x86_64", language: "docker", editable: false },
];

export class ParameterSyncError extends Error {
  readonly code = "PARAMETER_SYNC_FAILED";
  constructor(message: string) {
    super(message);
    this.name = "ParameterSyncError";
  }
}

export class PathBoundaryError extends Error {
  readonly code = "PATH_BOUNDARY_VIOLATION";
  constructor(message: string) {
    super(message);
    this.name = "PathBoundaryError";
  }
}

// Per-kernel in-process mutex queue to prevent overlapping writes on the same crate
const kernelLocks = new Map<string, Promise<void>>();

export async function withKernelLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = kernelLocks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  kernelLocks.set(id, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (kernelLocks.get(id) === chained) {
      kernelLocks.delete(id);
    }
  }
}

export function assertInsideRoot(rootDir: string, candidatePath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolvedCandidate !== resolvedRoot && !resolvedCandidate.startsWith(prefix)) {
    throw new PathBoundaryError(`Path escapes allowed root: ${candidatePath}`);
  }
  return resolvedCandidate;
}

export function isValidKernelId(id: string, kernelsDir: string = KERNELS_DIR): boolean {
  if (!/^[a-z0-9_]+$/.test(id)) return false;
  try {
    const metaPath = assertInsideRoot(kernelsDir, path.join(kernelsDir, id, "meta.json"));
    return fs.existsSync(metaPath);
  } catch {
    return false;
  }
}

export function getKernelDir(id: string, kernelsDir: string = KERNELS_DIR): string {
  if (!isValidKernelId(id, kernelsDir)) {
    throw new Error(`Unknown kernel id: ${id}`);
  }
  return assertInsideRoot(kernelsDir, path.join(kernelsDir, id));
}

export function readKernelMeta(id: string, kernelsDir: string = KERNELS_DIR): KernelMeta {
  const dir = getKernelDir(id, kernelsDir);
  return JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")) as KernelMeta;
}

function parseCurrentParamValue(
  anttContent: string,
  param: Omit<PolicyParameter, "currentValue">
): number {
  const regex = new RegExp(`^\\s*${param.key}\\s*=\\s*(\\d+)`, "m");
  const match = anttContent.match(regex);
  return match ? Number(match[1]) : param.defaultValue;
}

function buildUnfoldingGraph(
  meta: KernelMeta
): { nodes: UnfoldingGraphNode[]; edges: UnfoldingGraphEdge[] } {
  const nodeMap = new Map<string, UnfoldingGraphNode>();
  const edgeSet = new Set<string>();
  const edges: UnfoldingGraphEdge[] = [];

  const paramKeys = new Set(meta.parameters.map((p) => p.key));

  for (const param of meta.parameters) {
    nodeMap.set(`param:${param.key}`, {
      id: `param:${param.key}`,
      label: param.key,
      kind: "param",
    });
  }

  for (const clause of meta.clauses) {
    const fnId = `fn:${clause.fnName}`;
    if (!nodeMap.has(fnId)) {
      nodeMap.set(fnId, { id: fnId, label: `${clause.fnName}()`, kind: "fn" });
    }
    const thmId = `thm:${clause.theorem}`;
    nodeMap.set(thmId, {
      id: thmId,
      label: clause.theorem,
      kind: "theorem",
      tactic: clause.tactic,
    });

    const fnEdgeKey = `${fnId}->${thmId}`;
    if (!edgeSet.has(fnEdgeKey)) {
      edgeSet.add(fnEdgeKey);
      edges.push({ from: fnId, to: thmId });
    }

    for (const sym of clause.unfolds) {
      const targetId = paramKeys.has(sym) ? `param:${sym}` : `spec:${sym}`;
      if (!nodeMap.has(targetId)) {
        nodeMap.set(targetId, {
          id: targetId,
          label: sym,
          kind: paramKeys.has(sym) ? "param" : "spec",
        });
      }
      const key = `${targetId}->${thmId}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push({ from: targetId, to: thmId });
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
  };
}

function attachStaleFlag(
  verdict: KernelLastVerdict | undefined,
  currentRtSha: string,
  currentAnttSha: string
): KernelLastVerdict | null {
  if (!verdict) return null;
  const stale =
    (verdict.rtSha256 !== undefined && verdict.rtSha256 !== currentRtSha) ||
    (verdict.anttSha256 !== undefined && verdict.anttSha256 !== currentAnttSha);
  return { ...verdict, stale };
}

export function listKernelSummaries(kernelsDir: string = KERNELS_DIR): KernelSummary[] {
  if (!fs.existsSync(kernelsDir)) return [];
  const verdicts = getLatestVerdictsByKernel();
  const dirs = fs
    .readdirSync(kernelsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(kernelsDir, d.name, "meta.json")))
    .map((d) => d.name)
    .sort();

  return dirs.map((id) => {
    const meta = readKernelMeta(id, kernelsDir);
    const dir = path.join(kernelsDir, id);
    const rtContent = fs.readFileSync(path.join(dir, "src/lib.rt"), "utf8");
    const anttContent = fs.readFileSync(path.join(dir, "verify/src/Lib.antt"), "utf8");
    const sync = analyzeSourceSpecSync(rtContent, anttContent);

    return {
      id: meta.id,
      name: meta.name,
      domain: meta.domain,
      crateName: meta.crateName,
      target: meta.target,
      summary: meta.summary,
      clauseCount: meta.clauses.length,
      mutationCount: meta.mutations.length,
      parameterCount: meta.parameters.length,
      rtLines: rtContent.split("\n").length,
      anttLines: anttContent.split("\n").length,
      syncStatus: sync.status,
      syncMismatchCount: sync.mismatches.length,
      rtSha256: sync.rtSha256,
      anttSha256: sync.anttSha256,
      lastVerdict: attachStaleFlag(verdicts[meta.id], sync.rtSha256, sync.anttSha256),
    };
  });
}

export function getKernelDetail(id: string, kernelsDir: string = KERNELS_DIR): KernelDetail {
  const meta = readKernelMeta(id, kernelsDir);
  const dir = getKernelDir(id, kernelsDir);
  const verdicts = getLatestVerdictsByKernel();

  const files: CrateFileEntry[] = CRATE_FILE_ORDER.filter((f) =>
    fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, f.relPath))
  ).map((f) => {
    const content = fs.readFileSync(
      /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, f.relPath),
      "utf8"
    );
    return {
      ...f,
      content,
      lineCount: content.split("\n").length,
    };
  });

  const rtFile = files.find((f) => f.relPath === "src/lib.rt");
  const anttFile = files.find((f) => f.relPath === "verify/src/Lib.antt");
  const rtContent = rtFile?.content ?? "";
  const anttContent = anttFile?.content ?? "";
  const sync = analyzeSourceSpecSync(rtContent, anttContent);

  const parameters: PolicyParameter[] = meta.parameters.map((p) => ({
    ...p,
    currentValue: parseCurrentParamValue(anttContent, p),
  }));

  return {
    id: meta.id,
    name: meta.name,
    domain: meta.domain,
    crateName: meta.crateName,
    target: meta.target,
    summary: meta.summary,
    clauseCount: meta.clauses.length,
    mutationCount: meta.mutations.length,
    parameterCount: meta.parameters.length,
    rtLines: rtFile?.lineCount ?? 0,
    anttLines: anttFile?.lineCount ?? 0,
    syncStatus: sync.status,
    syncMismatchCount: sync.mismatches.length,
    rtSha256: sync.rtSha256,
    anttSha256: sync.anttSha256,
    lastVerdict: attachStaleFlag(verdicts[meta.id], sync.rtSha256, sync.anttSha256),
    clauses: meta.clauses,
    parameters,
    mutations: meta.mutations,
    evaluator: meta.evaluator,
    files,
    sync,
    graph: buildUnfoldingGraph(meta),
  };
}

/**
 * Atomically writes one or more files inside a crate using staged temp files
 * and rolls back any already-committed file if a subsequent rename fails.
 */
export function writeFilesTransactionally(
  writes: Array<{ filePath: string; content: string }>,
  renameFn: (oldPath: string, newPath: string) => void = fs.renameSync
): void {
  if (writes.length === 0) return;

  const nonce = crypto.randomBytes(6).toString("hex");
  const staged: Array<{
    filePath: string;
    tmpPath: string;
    backupContent: string | null;
    committed: boolean;
  }> = [];

  try {
    for (const w of writes) {
      const dir = path.dirname(w.filePath);
      const base = path.basename(w.filePath);
      const tmpPath = path.join(dir, `.${base}.${process.pid}.${nonce}.tmp`);
      const backupContent = fs.existsSync(w.filePath) ? fs.readFileSync(w.filePath, "utf8") : null;
      fs.writeFileSync(tmpPath, w.content, "utf8");
      staged.push({ filePath: w.filePath, tmpPath, backupContent, committed: false });
    }

    for (const item of staged) {
      renameFn(item.tmpPath, item.filePath);
      item.committed = true;
    }
  } catch (err) {
    // Roll back committed files and remove leftover temp files
    for (const item of staged) {
      if (item.committed && item.backupContent !== null) {
        try {
          const rollbackTmp = `${item.tmpPath}.rollback`;
          fs.writeFileSync(rollbackTmp, item.backupContent, "utf8");
          fs.renameSync(rollbackTmp, item.filePath);
        } catch {
          // best-effort rollback
        }
      }
      if (fs.existsSync(item.tmpPath)) {
        try {
          fs.rmSync(item.tmpPath, { force: true });
        } catch {
          // ignore cleanup failure
        }
      }
    }
    throw err;
  }
}

export function writeKernelSources(
  id: string,
  updates: { rtContent?: string; anttContent?: string },
  kernelsDir: string = KERNELS_DIR
): void {
  const dir = getKernelDir(id, kernelsDir);
  const writes: Array<{ filePath: string; content: string }> = [];
  if (typeof updates.rtContent === "string") {
    writes.push({
      filePath: assertInsideRoot(dir, path.join(dir, "src/lib.rt")),
      content: updates.rtContent,
    });
  }
  if (typeof updates.anttContent === "string") {
    writes.push({
      filePath: assertInsideRoot(dir, path.join(dir, "verify/src/Lib.antt")),
      content: updates.anttContent,
    });
  }
  writeFilesTransactionally(writes);
}

export function applyParametersToKernel(
  id: string,
  values: Record<string, number>,
  kernelsDir: string = KERNELS_DIR
): { rtContent: string; anttContent: string } {
  const meta = readKernelMeta(id, kernelsDir);
  const dir = getKernelDir(id, kernelsDir);
  const rtPath = assertInsideRoot(dir, path.join(dir, "src/lib.rt"));
  const anttPath = assertInsideRoot(dir, path.join(dir, "verify/src/Lib.antt"));

  let rtContent = fs.readFileSync(rtPath, "utf8");
  let anttContent = fs.readFileSync(anttPath, "utf8");

  for (const param of meta.parameters) {
    const val = values[param.key];
    if (typeof val !== "number" || !Number.isFinite(val)) continue;
    const clamped = Math.max(param.min, Math.min(param.max, Math.round(val)));

    const rtRegex = new RegExp(`^pub const ${param.key}: u64 = \\d+;`, "m");
    if (!rtRegex.test(rtContent)) {
      throw new ParameterSyncError(
        `Expected constant 'pub const ${param.key}: u64 = ...;' was not found in ${id}/src/lib.rt.`
      );
    }
    rtContent = rtContent.replace(rtRegex, param.rtPattern.replace("{{VALUE}}", String(clamped)));

    const anttRegex = new RegExp(`^${param.key} = \\d+`, "m");
    if (!anttRegex.test(anttContent)) {
      throw new ParameterSyncError(
        `Expected constant '${param.key} = ...' was not found in ${id}/verify/src/Lib.antt.`
      );
    }
    anttContent = anttContent.replace(
      anttRegex,
      param.anttPattern.replace("{{VALUE}}", String(clamped))
    );
  }

  writeKernelSources(id, { rtContent, anttContent }, kernelsDir);
  return { rtContent, anttContent };
}
