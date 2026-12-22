import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ParameterSyncError,
  PathBoundaryError,
  applyParametersToKernel,
  assertInsideRoot,
  isValidKernelId,
  withKernelLock,
  writeFilesTransactionally,
} from "../src/lib/kernel-store";
import { KERNELS_DIR } from "../src/lib/paths";

function copyFixtureCrate(crateId: string): string {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "caliper-store-test-"));
  const src = path.join(KERNELS_DIR, crateId);
  const dst = path.join(tmpRoot, crateId);
  fs.cpSync(src, dst, { recursive: true });
  return tmpRoot;
}

test("rejects path traversal and invalid kernel ids", () => {
  assert.equal(isValidKernelId("../etc"), false);
  assert.equal(isValidKernelId("clearing_ledger/../../x"), false);
  assert.equal(isValidKernelId("UPPERCASE"), false);
  assert.equal(isValidKernelId("clearing_ledger"), true);

  assert.throws(
    () => assertInsideRoot("/tmp/caliper-root", "/tmp/other/secret.txt"),
    PathBoundaryError
  );
});

test("writeFilesTransactionally rolls back first file if second rename fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caliper-tx-"));
  try {
    const fileA = path.join(dir, "a.rt");
    const fileB = path.join(dir, "b.antt");
    fs.writeFileSync(fileA, "original A", "utf8");
    fs.writeFileSync(fileB, "original B", "utf8");

    let calls = 0;
    assert.throws(() => {
      writeFilesTransactionally(
        [
          { filePath: fileA, content: "updated A" },
          { filePath: fileB, content: "updated B" },
        ],
        (oldPath, newPath) => {
          calls += 1;
          if (calls === 2) {
            throw new Error("Simulated disk failure on second file");
          }
          fs.renameSync(oldPath, newPath);
        }
      );
    }, /Simulated disk failure/);

    assert.equal(fs.readFileSync(fileA, "utf8"), "original A");
    assert.equal(fs.readFileSync(fileB, "utf8"), "original B");
    const leftoverTmp = fs.readdirSync(dir).filter((f) => f.endsWith(".tmp"));
    assert.equal(leftoverTmp.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("applyParametersToKernel updates both .rt and .antt and throws if pattern is missing", () => {
  const tmpKernels = copyFixtureCrate("clearing_ledger");
  try {
    const res = applyParametersToKernel(
      "clearing_ledger",
      { MAX_FEE_BPS: 300, MIN_RESERVE_CENTS: 2000 },
      tmpKernels
    );
    assert.match(res.rtContent, /^pub const MAX_FEE_BPS: u64 = 300;/m);
    assert.match(res.anttContent, /^MAX_FEE_BPS = 300$/m);
    assert.match(res.rtContent, /^pub const MIN_RESERVE_CENTS: u64 = 2000;/m);
    assert.match(res.anttContent, /^MIN_RESERVE_CENTS = 2000$/m);

    // Corrupt .rt so MAX_FEE_BPS line is missing and ensure ParameterSyncError is thrown
    const rtPath = path.join(tmpKernels, "clearing_ledger/src/lib.rt");
    fs.writeFileSync(rtPath, "// missing constants\n", "utf8");
    assert.throws(
      () => applyParametersToKernel("clearing_ledger", { MAX_FEE_BPS: 100 }, tmpKernels),
      ParameterSyncError
    );
  } finally {
    fs.rmSync(tmpKernels, { recursive: true, force: true });
  }
});

test("withKernelLock serializes concurrent async operations on the same kernel", async () => {
  const events: string[] = [];

  await Promise.all([
    withKernelLock("clearing_ledger", async () => {
      events.push("start-1");
      await new Promise((r) => setTimeout(r, 30));
      events.push("end-1");
    }),
    withKernelLock("clearing_ledger", async () => {
      events.push("start-2");
      await new Promise((r) => setTimeout(r, 10));
      events.push("end-2");
    }),
  ]);

  assert.deepEqual(events, ["start-1", "end-1", "start-2", "end-2"]);
});
