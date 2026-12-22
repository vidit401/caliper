import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  extractCounterexampleLines,
  mapExitToVerdict,
  parseAnttDiagnostics,
  runAnttCheck,
} from "../src/lib/antt-runner";
import { KERNELS_DIR, resolveAnttBinary } from "../src/lib/paths";

test("maps AnTT exit codes and hole output accurately", () => {
  assert.equal(mapExitToVerdict(0, "13 declaration(s) admitted, 0 rejected, 0 with holes"), "accepted");
  assert.equal(mapExitToVerdict(1, "TacticRefused: goal does not follow"), "refused");
  assert.equal(mapExitToVerdict(3, "ResourceLimit exceeded"), "limit");
  assert.equal(mapExitToVerdict(2, "Parse error"), "error");
});

test("parses line/column diagnostics and counterexample witnesses", () => {
  const stderr = `src/Lib.antt:42:12: TacticRefused: in \`fee_never_exceeds_amount\`: the goal does not follow
  at amount = 1, fee_bps = 10500`;
  const diags = parseAnttDiagnostics("", stderr);
  assert.equal(diags.length, 1);
  assert.equal(diags[0].line, 42);
  assert.equal(diags[0].column, 12);

  const cx = extractCounterexampleLines("", stderr);
  assert.ok(cx.some((line) => line.includes("10500")));
});

test("live AnTT binary accepts clearing_ledger when installed locally", async (t) => {
  if (!fs.existsSync(resolveAnttBinary())) {
    t.skip("Local antt binary not built in this environment");
    return;
  }
  const verifyDir = path.join(KERNELS_DIR, "clearing_ledger/verify");
  const result = await runAnttCheck(verifyDir, { noCache: true });
  assert.equal(result.raw.exitCode, 0);
  assert.equal(result.status, "accepted");
});
