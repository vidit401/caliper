import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PAYLOAD_BYTES,
  checkPayloadSize,
  checkWriteGuard,
  verifyApiToken,
} from "../src/lib/security";

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void
): void {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("blocks write operations when CALIPER_READ_ONLY is enabled", () => {
  withEnv({ CALIPER_READ_ONLY: "true", CALIPER_API_TOKEN: undefined }, () => {
    const req = new Request("http://localhost:3000/api/kernels/clearing_ledger/synthesize", {
      method: "POST",
    });
    const res = checkWriteGuard(req);
    assert.ok(res);
    assert.equal(res.status, 403);
  });
});

test("enforces optional bearer or X-Caliper-Token authentication", () => {
  withEnv({ CALIPER_READ_ONLY: undefined, CALIPER_API_TOKEN: "secret-token-123" }, () => {
    const unauth = new Request("http://localhost:3000/api/test", { method: "POST" });
    assert.equal(verifyApiToken(unauth), false);
    assert.equal(checkWriteGuard(unauth)?.status, 401);

    const wrong = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { Authorization: "Bearer wrong-token" },
    });
    assert.equal(verifyApiToken(wrong), false);

    const bearerOk = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { Authorization: "Bearer secret-token-123" },
    });
    assert.equal(verifyApiToken(bearerOk), true);
    assert.equal(checkWriteGuard(bearerOk), null);

    const headerOk = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "X-Caliper-Token": "secret-token-123" },
    });
    assert.equal(verifyApiToken(headerOk), true);
  });
});

test("rejects oversized request payloads", () => {
  assert.equal(checkPayloadSize("small body"), null);
  const oversized = "x".repeat(MAX_PAYLOAD_BYTES + 1);
  const err = checkPayloadSize(oversized);
  assert.ok(err);
  assert.equal(err.status, 413);
});
