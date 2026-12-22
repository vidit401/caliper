import fs from "node:fs";
import path from "node:path";
import { KERNELS_DIR } from "./paths";
import { getLatestVerdictsByKernel } from "./audit-store";
import type {
  CrateFileEntry,
  KernelDetail,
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

export function isValidKernelId(id: string): boolean {
  return /^[a-z0-9_]+$/.test(id) && fs.existsSync(path.join(KERNELS_DIR, id, "meta.json"));
}

export function getKernelDir(id: string): string {
  if (!isValidKernelId(id)) {
    throw new Error(`Unknown kernel id: ${id}`);
  }
  return path.join(KERNELS_DIR, id);
}

export function readKernelMeta(id: string): KernelMeta {
  const dir = getKernelDir(id);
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

export function listKernelSummaries(): KernelSummary[] {
  if (!fs.existsSync(KERNELS_DIR)) return [];
  const verdicts = getLatestVerdictsByKernel();
  const dirs = fs
    .readdirSync(KERNELS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(KERNELS_DIR, d.name, "meta.json")))
    .map((d) => d.name)
    .sort();

  return dirs.map((id) => {
    const meta = readKernelMeta(id);
    const dir = path.join(KERNELS_DIR, id);
    const rtContent = fs.readFileSync(path.join(dir, "src/lib.rt"), "utf8");
    const anttContent = fs.readFileSync(path.join(dir, "verify/src/Lib.antt"), "utf8");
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
      lastVerdict: verdicts[meta.id] ?? null,
    };
  });
}

export function getKernelDetail(id: string): KernelDetail {
  const meta = readKernelMeta(id);
  const dir = getKernelDir(id);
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
  const anttContent = anttFile?.content ?? "";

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
    lastVerdict: verdicts[meta.id] ?? null,
    clauses: meta.clauses,
    parameters,
    mutations: meta.mutations,
    evaluator: meta.evaluator,
    files,
    graph: buildUnfoldingGraph(meta),
  };
}

export function writeKernelSources(
  id: string,
  updates: { rtContent?: string; anttContent?: string }
): void {
  const dir = getKernelDir(id);
  if (typeof updates.rtContent === "string") {
    fs.writeFileSync(path.join(dir, "src/lib.rt"), updates.rtContent, "utf8");
  }
  if (typeof updates.anttContent === "string") {
    fs.writeFileSync(path.join(dir, "verify/src/Lib.antt"), updates.anttContent, "utf8");
  }
}

export function applyParametersToKernel(
  id: string,
  values: Record<string, number>
): { rtContent: string; anttContent: string } {
  const meta = readKernelMeta(id);
  const dir = getKernelDir(id);
  let rtContent = fs.readFileSync(path.join(dir, "src/lib.rt"), "utf8");
  let anttContent = fs.readFileSync(path.join(dir, "verify/src/Lib.antt"), "utf8");

  for (const param of meta.parameters) {
    const val = values[param.key];
    if (typeof val !== "number" || !Number.isFinite(val)) continue;
    const clamped = Math.max(param.min, Math.min(param.max, Math.round(val)));

    const rtRegex = new RegExp(`pub const ${param.key}: u64 = \\d+;`);
    rtContent = rtContent.replace(rtRegex, param.rtPattern.replace("{{VALUE}}", String(clamped)));

    const anttRegex = new RegExp(`^${param.key} = \\d+`, "m");
    anttContent = anttContent.replace(
      anttRegex,
      param.anttPattern.replace("{{VALUE}}", String(clamped))
    );
  }

  writeKernelSources(id, { rtContent, anttContent });
  return { rtContent, anttContent };
}
