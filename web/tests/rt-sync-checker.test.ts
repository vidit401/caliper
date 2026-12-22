import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { analyzeSourceSpecSync } from "../src/lib/rt-sync-checker";
import { KERNELS_DIR } from "../src/lib/paths";

const CRATE_IDS = [
  "clearing_ledger",
  "tier_pricing",
  "rate_limiter",
  "rbac_gate",
  "equity_waterfall",
];

test("all five included crates pass source/spec structural sync", () => {
  for (const id of CRATE_IDS) {
    const rt = fs.readFileSync(path.join(KERNELS_DIR, id, "src/lib.rt"), "utf8");
    const antt = fs.readFileSync(path.join(KERNELS_DIR, id, "verify/src/Lib.antt"), "utf8");
    const res = analyzeSourceSpecSync(rt, antt);
    assert.equal(
      res.status,
      "synced",
      `Expected ${id} to be synced, got mismatches: ${JSON.stringify(res.mismatches)}`
    );
    assert.equal(res.mismatches.length, 0);
    assert.equal(res.rtSha256.length, 64);
    assert.equal(res.anttSha256.length, 64);
    assert.notEqual(res.rtSha256, res.anttSha256);
  }
});

test("detects constant drift when only src/lib.rt changes", () => {
  const rt = fs.readFileSync(path.join(KERNELS_DIR, "clearing_ledger/src/lib.rt"), "utf8");
  const antt = fs.readFileSync(
    path.join(KERNELS_DIR, "clearing_ledger/verify/src/Lib.antt"),
    "utf8"
  );

  const driftedRt = rt.replace("pub const MAX_FEE_BPS: u64 = 250;", "pub const MAX_FEE_BPS: u64 = 999;");
  const res = analyzeSourceSpecSync(driftedRt, antt);

  assert.equal(res.status, "drifted");
  assert.ok(res.mismatches.some((m) => m.kind === "constant" && m.symbol === "MAX_FEE_BPS"));
});

test("detects arithmetic operator drift inside a Rattle function body", () => {
  const rt = fs.readFileSync(path.join(KERNELS_DIR, "clearing_ledger/src/lib.rt"), "utf8");
  const antt = fs.readFileSync(
    path.join(KERNELS_DIR, "clearing_ledger/verify/src/Lib.antt"),
    "utf8"
  );

  // Sabotage compute_fee to divide by 100 instead of 10000 in .rt only
  const driftedRt = rt.replace("(amount * fee_bps) / 10000", "(amount * fee_bps) / 100");
  const res = analyzeSourceSpecSync(driftedRt, antt);

  assert.equal(res.status, "drifted");
  assert.ok(res.mismatches.some((m) => m.kind === "expression" && m.symbol === "compute_fee"));
});

test("detects flipped comparison direction in Rattle branch guard", () => {
  const rt = fs.readFileSync(path.join(KERNELS_DIR, "clearing_ledger/src/lib.rt"), "utf8");
  const antt = fs.readFileSync(
    path.join(KERNELS_DIR, "clearing_ledger/verify/src/Lib.antt"),
    "utf8"
  );

  const driftedRt = rt.replace(
    "if state.src_bal < amount + MIN_RESERVE_CENTS",
    "if state.src_bal > amount + MIN_RESERVE_CENTS"
  );
  const res = analyzeSourceSpecSync(driftedRt, antt);

  assert.equal(res.status, "drifted");
  assert.ok(res.mismatches.some((m) => m.kind === "branch" && m.symbol === "settle_transfer"));
});

test("detects struct field mismatch between .rt and .antt", () => {
  const rt = fs.readFileSync(path.join(KERNELS_DIR, "clearing_ledger/src/lib.rt"), "utf8");
  const antt = fs.readFileSync(
    path.join(KERNELS_DIR, "clearing_ledger/verify/src/Lib.antt"),
    "utf8"
  );

  const driftedRt = rt.replace("pub fee_pool: u64,", "pub fee_bucket: u64,");
  const res = analyzeSourceSpecSync(driftedRt, antt);

  assert.equal(res.status, "drifted");
  assert.ok(res.mismatches.some((m) => m.kind === "struct" && m.symbol === "ClearingState"));
});
