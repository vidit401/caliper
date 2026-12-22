# Architecture

How Caliper is structured under the hood.

## Two verification paths

Rattle compiles to x86-64 Linux via Bazel, while its contract and proof layer runs on **AnTT** (a Rust implementation of Cartesian cubical type theory). Because AnTT builds natively on macOS and Linux, every crate under `kernels/<id>/` contains both:

1. **The Bazel Rattle crate** (`MODULE.bazel`, `BUILD.bazel`, `Dockerfile.x86_64`, `src/lib.rt`, `specs/Lib.antt`, `proofs/Invariants.antt`, `proofs/Lib.antt`) for native x86-64 Linux MIR-to-ELF builds.
2. **A standalone AnTT verification package** (`verify/antt-project.json`, `verify/src/Lib.antt`) checked live by the local `antt` binary.

`meta.json` maps line ranges between `.rt` clauses and `.antt` theorems, declares tunable constants, lists fault mutations, and provides `antt nf` evaluation templates.

## Keeping `.rt` and `.antt` honest

In standalone AnTT mode, proving `verify/src/Lib.antt` does not automatically prove `src/lib.rt`. To prevent stale or misleading green statuses:

- **`rt-sync-checker.ts`** parses `src/lib.rt` and `verify/src/Lib.antt` on every load and check, comparing declared `pub const` values, struct/record fields, function presence, arithmetic operators, numeric literals, and branch guard directions.
- Both `rtSha256` and `anttSha256` are recorded independently on every check and audit row. If either file changes on disk after a run, previous verdicts automatically flip to `Stale`.
- **`rattle-runner.ts`** detects whether the host is `linux/x64` with Bazel and a bootstrapped `rattle` binary (`CALIPER_RATTLE_BIN`). When present, native MIR-to-x86-64 verification runs alongside AnTT; otherwise the UI marks native verification `x86-64 Linux only`.

## Backend modules (`web/src/lib/`)

- **`paths.ts`** resolves the project root, `kernels/`, `data/`, and tool binaries (`CALIPER_ANTT_BIN`, `CALIPER_ANTT_STD`, `CALIPER_ANTT_NATIVE`).
- **`antt-runner.ts`** invokes `antt` via Node's `execFile` (no shell parsing) with a 45s timeout and `--no-cache`. Buffer checks, fault mutations, and `antt nf` probes run in short-lived temp directories that are removed in `finally` blocks.
- **`kernel-store.ts`** enforces path-boundary assertions, serializes concurrent mutations with a per-kernel async mutex (`withKernelLock`), writes multi-file updates via staged temp files with rollback on failure (`writeFilesTransactionally`), and throws `ParameterSyncError` if any expected constant replacement fails to match.
- **`security.ts`** enforces optional `CALIPER_READ_ONLY=true` mode, timing-safe `CALIPER_API_TOKEN` authentication on disk-writing endpoints, and a 256 KiB payload size cap.
- **`audit-store.ts`** appends every verification, mutation, evaluation, synthesis, and certificate run to `data/audit-ledger.json` via atomic temp-file rename.
- **`crate-bundler.ts`** builds a `.tar.gz` archive of any crate (excluding `meta.json` and caches) for x86-64 Linux builds.

## Frontend structure (`web/src/`)

- **`app/page.tsx`** is a Server Component that loads initial crate summaries, active crate detail, toolchain capabilities, and audit history before hydrating `CaliperConsole`.
- **`hooks/useCaliperWorkspace.ts`** owns client state, keyboard shortcuts (`⌘K`, `⌘↵`, `⌘1` to `⌘5`), and API calls through `lib/caliper.api.ts`.
- **`components/`** is organized into `shell/` (top rail, crate registry, command palette), `workbench/` (linked editor, 3-axis verification inspector, unfolding SVG), `views/` (evaluator, mutations, certificates, audit ledger), and `ui/` (shared primitives).
