# Security

## Scope and limitations

Caliper invokes **Anthropic's Rattle and AnTT**, both of which are unaudited research previews. Do not treat verdicts from this workbench as a production security audit.

Caliper is built as a **local developer tool**:
- API routes execute the local `antt` binary (and `bazel` when present on x86-64 Linux) plus `tar` via `execFile` with fixed argument arrays and timeouts.
- Write actions (**Save & verify** and **Synthesize & prove**) update files under `kernels/` using path-boundary checks, per-kernel locking, and atomic temp-file rollback.

## Guardrails for shared or demo deployments

If you run Caliper anywhere beyond `localhost`, enable the built-in write guardrails in `web/.env.local`:

- `CALIPER_READ_ONLY=true`: blocks all disk-writing routes with HTTP `403`. Live buffer checks, fault mutations, `antt nf` evaluations, and certificate extraction continue working inside ephemeral temp directories.
- `CALIPER_API_TOKEN=<secret>`: requires a matching `Authorization: Bearer <secret>` or `X-Caliper-Token: <secret>` header (checked with `crypto.timingSafeEqual`) before allowing disk writes.

Even with these enabled, do not expose Caliper directly to the public internet without container isolation, resource limits, and a reverse proxy.

## Reporting a vulnerability

If you find a security bug in Caliper itself (such as path traversal, command injection, or unsafe archive handling), please open a private security advisory on GitHub rather than a public issue, and include reproduction steps.
