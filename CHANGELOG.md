# Changelog

## 0.2.0 (2026-12-22)

Hardening, source/spec drift verification, and automated tests.

- Added structural `.rt` to `.antt` drift analyzer (`rt-sync-checker.ts`) checking constants, struct/record fields, function bodies, arithmetic operators, literals, and branch directions.
- Added explicit 3-axis verification status (`Native Rattle`, `Standalone AnTT`, `Source / spec sync`) with independent `rtSha256` and `anttSha256` provenance hashes and automatic stale verdict invalidation.
- Added **Test .rt drift** action in the workbench to demonstrate catching a sabotaged `.rt` implementation even while the standalone AnTT spec still passes.
- Added optional native x86-64 Linux Rattle/Bazel detection and execution (`rattle-runner.ts`).
- Hardened `kernel-store.ts` with per-kernel async write locking, atomic multi-file transactions with rollback on failure, canonical path boundary checks, and strict `ParameterSyncError` validation.
- Added `CALIPER_READ_ONLY`, timing-safe `CALIPER_API_TOKEN` auth on write routes, and 256 KiB payload limits (`security.ts`).
- Added 15 automated unit and integration tests (`pnpm test`) and wired them into GitHub Actions CI.

## 0.1.0 (2026-12-22)

Initial open-source release.

- Native AnTT runner (`antt check`, `antt type`, `antt nf`, `antt print --standalone`) with zero-trust `--no-cache` execution.
- Five verified Rattle crates (`clearing_ledger`, `tier_pricing`, `rate_limiter`, `rbac_gate`, `equity_waterfall`) covering 30 formal theorems and 15 adversarial fault mutations.
- Next.js workbench with dual-pane `.rt` / `.antt` contract linking, live `?hole` probing, policy parameter synthesizer, unfolding dependency graph, symbolic evaluator, fault refuter, standalone certificate viewer, Bazel `.tar.gz` exporter, and persistent local audit ledger.
- Bootstrap and verification scripts (`scripts/setup-antt.sh`, `scripts/verify-kernels.sh`) plus GitHub Actions CI.
