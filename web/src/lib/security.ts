import crypto from "node:crypto";

export const MAX_PAYLOAD_BYTES = 256 * 1024;

export function isReadOnlyMode(): boolean {
  const raw = process.env.CALIPER_READ_ONLY?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function getConfiguredApiToken(): string | null {
  const token = process.env.CALIPER_API_TOKEN?.trim();
  return token ? token : null;
}

export function verifyApiToken(req: Request): boolean {
  const expected = getConfiguredApiToken();
  if (!expected) return true;

  const authHeader = req.headers.get("authorization");
  const bearer = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const headerToken = req.headers.get("x-caliper-token")?.trim() || null;
  const candidate = bearer ?? headerToken;
  if (!candidate) return false;

  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface WriteGuardFailure {
  status: number;
  error: string;
}

/**
 * Enforces read-only mode and optional bearer-token authentication on routes
 * that persist modifications under kernels/.
 */
export function checkWriteGuard(req: Request): WriteGuardFailure | null {
  if (isReadOnlyMode()) {
    return {
      status: 403,
      error: "Caliper is running in read-only mode (CALIPER_READ_ONLY=true). Disk writes are disabled.",
    };
  }
  if (!verifyApiToken(req)) {
    return {
      status: 401,
      error: "Unauthorized: valid Bearer token or X-Caliper-Token header required for write actions.",
    };
  }
  return null;
}

export function checkPayloadSize(rawText: string): WriteGuardFailure | null {
  if (Buffer.byteLength(rawText, "utf8") > MAX_PAYLOAD_BYTES) {
    return {
      status: 413,
      error: `Payload exceeds maximum size of ${MAX_PAYLOAD_BYTES} bytes.`,
    };
  }
  return null;
}
