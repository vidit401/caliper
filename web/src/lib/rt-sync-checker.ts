import crypto from "node:crypto";
import type { SourceSpecSyncResult, SyncMismatch } from "@/types/caliper";

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function stripRtComments(src: string): string {
  return src
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, ""))
    .join("\n");
}

function stripAnttComments(src: string): string {
  return src
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");
}

function parseRtConstants(src: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /^\s*pub\s+const\s+([A-Z0-9_]+)\s*:\s*u64\s*=\s*(\d+)\s*;/gm;
  for (const m of src.matchAll(re)) {
    map.set(m[1], m[2]);
  }
  return map;
}

function parseAnttConstants(src: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /^abbrev\s+pub\s+([A-Z0-9_]+)\s*:\s*ℕ\s*\n\s*\1\s*=\s*(\d+)/gm;
  for (const m of src.matchAll(re)) {
    map.set(m[1], m[2]);
  }
  return map;
}

function parseRtStructs(src: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const re = /pub\s+struct\s+([A-Za-z0-9_]+)\s*\{([^}]*)\}/gm;
  for (const m of src.matchAll(re)) {
    const fields = Array.from(m[2].matchAll(/pub\s+([a-z0-9_]+)\s*:/g)).map((f) => f[1]);
    map.set(m[1], fields);
  }
  return map;
}

function parseAnttRecords(src: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const re = /^pub\s+record\s+([A-Za-z0-9_]+)\s*:\s*Type\s+0\s+where\s*\n((?:[ \t]+pub\s+[^\n]+\n?)+)/gm;
  for (const m of src.matchAll(re)) {
    const fields = Array.from(m[2].matchAll(/pub\s+([a-z0-9_]+)\s*:/g)).map((f) => f[1]);
    map.set(m[1], fields);
  }
  return map;
}

interface ParsedFn {
  name: string;
  body: string;
}

function parseRtFunctions(src: string): Map<string, ParsedFn> {
  const clean = stripRtComments(src);
  const map = new Map<string, ParsedFn>();
  const fnRe = /pub\s+fn\s+([a-z0-9_]+)\s*\([^)]*\)\s*->\s*[^{\n]+/g;

  for (const m of clean.matchAll(fnRe)) {
    const name = m[1];
    let idx = (m.index ?? 0) + m[0].length;
    // Skip requires/ensures contract blocks before the function body `{ ... }`
    while (idx < clean.length) {
      while (idx < clean.length && /\s/.test(clean[idx])) idx++;
      const rest = clean.slice(idx);
      const contractMatch = rest.match(/^(requires|ensures)(?:\s+[a-z0-9_]+)?\s*\{/);
      if (contractMatch) {
        idx += contractMatch[0].length;
        let depth = 1;
        while (idx < clean.length && depth > 0) {
          if (clean[idx] === "{") depth++;
          else if (clean[idx] === "}") depth--;
          idx++;
        }
        continue;
      }
      if (clean[idx] === "{") {
        const bodyStart = idx + 1;
        idx++;
        let depth = 1;
        while (idx < clean.length && depth > 0) {
          if (clean[idx] === "{") depth++;
          else if (clean[idx] === "}") depth--;
          idx++;
        }
        const body = clean.slice(bodyStart, idx - 1).trim();
        map.set(name, { name, body });
      }
      break;
    }
  }
  return map;
}

function parseAnttFunctions(src: string): Map<string, ParsedFn> {
  const clean = stripAnttComments(src);
  const map = new Map<string, ParsedFn>();
  const lines = clean.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const sig = lines[i].match(/^abbrev\s+pub\s+([a-z][a-z0-9_]*)\s*:/);
    if (!sig) continue;
    const name = sig[1];
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === "") j++;
    if (j >= lines.length) continue;
    const eqLine = lines[j];
    const eqIdx = eqLine.indexOf("=");
    if (eqIdx === -1) continue;

    const bodyLines = [eqLine.slice(eqIdx + 1)];
    j++;
    while (j < lines.length && (lines[j].startsWith(" ") || lines[j].startsWith("\t"))) {
      bodyLines.push(lines[j]);
      j++;
    }
    map.set(name, { name, body: bodyLines.join("\n").trim() });
  }
  return map;
}

interface SemanticFingerprint {
  literals: string[];
  arithmeticOps: string[];
  fieldWrites: string[];
  hasBranch: boolean;
  branchDirections: string[];
}

function fingerprintRtBody(body: string): SemanticFingerprint {
  const literals = Array.from(body.matchAll(/\b\d+\b/g))
    .map((m) => m[0])
    .sort();

  const ops = new Set<string>();
  for (const op of ["+", "-", "*", "/"]) {
    if (body.includes(` ${op} `)) ops.add(op);
  }

  const fieldWrites = Array.from(body.matchAll(/^\s*([a-z0-9_]+)\s*:/gm))
    .map((m) => m[1])
    .sort();

  const hasBranch = /\bif\b/.test(body) || /&&/.test(body);
  const branchDirections: string[] = [];
  if (/\bif\b[^\{\n]*</.test(body)) branchDirections.push("lt");
  if (/\bif\b[^\{\n]*>=/.test(body) || />=/.test(body)) branchDirections.push("ge");
  if (/\bif\b[^\{\n]*>[^=]/.test(body)) branchDirections.push("gt");
  if (/==/.test(body)) branchDirections.push("eq");
  if (/!=/.test(body)) branchDirections.push("ne");

  return {
    literals,
    arithmeticOps: Array.from(ops).sort(),
    fieldWrites,
    hasBranch,
    branchDirections: branchDirections.sort(),
  };
}

function fingerprintAnttBody(body: string): SemanticFingerprint {
  // Ignore trivial 0/1 literals only when matching against RT literals; capture all numeric literals
  const literals = Array.from(body.matchAll(/\b\d+\b/g))
    .map((m) => m[0])
    .sort();

  const ops = new Set<string>();
  for (const op of ["+", "-", "*", "/"]) {
    if (body.includes(` ${op} `)) ops.add(op);
  }

  const fieldWrites = Array.from(body.matchAll(/\b([a-z0-9_]+)\s*=/g))
    .map((m) => m[1])
    .sort();

  const hasBranch = /\b(cond|min|eqb|leb|ltb)\b/.test(body);
  const branchDirections: string[] = [];
  if (/\bltb\b/.test(body) || /\bmin\b/.test(body)) branchDirections.push("lt");
  if (/\bleb\b/.test(body)) branchDirections.push("ge");
  if (/\beqb\b/.test(body)) branchDirections.push("eq");

  return {
    literals,
    arithmeticOps: Array.from(ops).sort(),
    fieldWrites,
    hasBranch,
    branchDirections: branchDirections.sort(),
  };
}

function uniqueSorted(items: string[]): string[] {
  return Array.from(new Set(items)).sort();
}

/**
 * Checks structural and expression alignment between Rattle `src/lib.rt` and
 * standalone `verify/src/Lib.antt` so drift is surfaced immediately instead of
 * showing a misleading green verdict.
 */
export function analyzeSourceSpecSync(
  rtContent: string,
  anttContent: string
): SourceSpecSyncResult {
  const mismatches: SyncMismatch[] = [];

  const rtConsts = parseRtConstants(rtContent);
  const anttConsts = parseAnttConstants(anttContent);

  for (const [key, rtVal] of rtConsts.entries()) {
    const anttVal = anttConsts.get(key);
    if (anttVal === undefined) {
      mismatches.push({
        kind: "constant",
        symbol: key,
        rtSnippet: `pub const ${key}: u64 = ${rtVal};`,
        anttSnippet: "(missing in Lib.antt)",
        reason: `Constant ${key} exists in src/lib.rt but is missing in verify/src/Lib.antt.`,
      });
    } else if (anttVal !== rtVal) {
      mismatches.push({
        kind: "constant",
        symbol: key,
        rtSnippet: `pub const ${key}: u64 = ${rtVal};`,
        anttSnippet: `${key} = ${anttVal}`,
        reason: `Constant ${key} drifted: src/lib.rt has ${rtVal}, verify/src/Lib.antt has ${anttVal}.`,
      });
    }
  }
  for (const [key, anttVal] of anttConsts.entries()) {
    if (!rtConsts.has(key)) {
      mismatches.push({
        kind: "constant",
        symbol: key,
        rtSnippet: "(missing in src/lib.rt)",
        anttSnippet: `${key} = ${anttVal}`,
        reason: `Constant ${key} exists in verify/src/Lib.antt but is missing in src/lib.rt.`,
      });
    }
  }

  const rtStructs = parseRtStructs(rtContent);
  const anttRecords = parseAnttRecords(anttContent);
  for (const [name, rtFields] of rtStructs.entries()) {
    const anttFields = anttRecords.get(name);
    if (!anttFields) {
      mismatches.push({
        kind: "struct",
        symbol: name,
        rtSnippet: `struct ${name} { ${rtFields.join(", ")} }`,
        anttSnippet: "(missing record in Lib.antt)",
        reason: `Struct ${name} in src/lib.rt has no matching record in verify/src/Lib.antt.`,
      });
    } else if (rtFields.join(",") !== anttFields.join(",")) {
      mismatches.push({
        kind: "struct",
        symbol: name,
        rtSnippet: `struct ${name} { ${rtFields.join(", ")} }`,
        anttSnippet: `record ${name} { ${anttFields.join(", ")} }`,
        reason: `Fields of ${name} do not match between src/lib.rt and verify/src/Lib.antt.`,
      });
    }
  }

  const rtFns = parseRtFunctions(rtContent);
  const anttFns = parseAnttFunctions(anttContent);
  for (const [name, rtFn] of rtFns.entries()) {
    const anttFn = anttFns.get(name);
    if (!anttFn) {
      mismatches.push({
        kind: "function",
        symbol: name,
        rtSnippet: `pub fn ${name}(...)`,
        anttSnippet: "(missing abbrev pub in Lib.antt)",
        reason: `Function ${name} in src/lib.rt has no matching specification definition in verify/src/Lib.antt.`,
      });
      continue;
    }

    const rtFp = fingerprintRtBody(rtFn.body);
    const anttFp = fingerprintAnttBody(anttFn.body);

    const rtOps = rtFp.arithmeticOps.join(" ");
    const anttOps = anttFp.arithmeticOps.join(" ");
    if (rtOps !== anttOps) {
      mismatches.push({
        kind: "expression",
        symbol: name,
        rtSnippet: `ops: [${rtOps || "none"}]`,
        anttSnippet: `ops: [${anttOps || "none"}]`,
        reason: `Arithmetic operators in ${name}() differ between src/lib.rt (${rtOps || "none"}) and verify/src/Lib.antt (${anttOps || "none"}).`,
      });
    }

    const rtLits = uniqueSorted(rtFp.literals).join(",");
    const anttLits = uniqueSorted(anttFp.literals).join(",");
    if (rtLits !== anttLits) {
      mismatches.push({
        kind: "expression",
        symbol: name,
        rtSnippet: `literals: [${rtLits || "none"}]`,
        anttSnippet: `literals: [${anttLits || "none"}]`,
        reason: `Numeric literals in ${name}() differ between src/lib.rt (${rtLits || "none"}) and verify/src/Lib.antt (${anttLits || "none"}).`,
      });
    }

    if (rtFp.fieldWrites.join(",") !== anttFp.fieldWrites.join(",")) {
      mismatches.push({
        kind: "expression",
        symbol: name,
        rtSnippet: `fields: [${rtFp.fieldWrites.join(", ")}]`,
        anttSnippet: `fields: [${anttFp.fieldWrites.join(", ")}]`,
        reason: `Constructed record fields in ${name}() differ between src/lib.rt and verify/src/Lib.antt.`,
      });
    }

    if (rtFp.hasBranch !== anttFp.hasBranch) {
      mismatches.push({
        kind: "branch",
        symbol: name,
        rtSnippet: rtFp.hasBranch ? "conditional branch present" : "no branch",
        anttSnippet: anttFp.hasBranch ? "conditional/min present" : "no branch",
        reason: `Branch structure in ${name}() does not match between src/lib.rt and verify/src/Lib.antt.`,
      });
    } else if (rtFp.branchDirections.includes("gt") && !anttFp.branchDirections.includes("gt")) {
      mismatches.push({
        kind: "branch",
        symbol: name,
        rtSnippet: "uses '>' comparison",
        anttSnippet: `spec uses [${anttFp.branchDirections.join(", ")}]`,
        reason: `Comparison direction in ${name}() uses '>' in src/lib.rt, diverging from verify/src/Lib.antt.`,
      });
    }
  }

  return {
    status: mismatches.length === 0 ? "synced" : "drifted",
    rtSha256: sha256(rtContent),
    anttSha256: sha256(anttContent),
    checkedConstants: rtConsts.size,
    checkedStructs: rtStructs.size,
    checkedFunctions: rtFns.size,
    mismatches,
  };
}
