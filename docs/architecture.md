# Architecture

A quick tour of how Caliper works under the hood.

## How Rattle and AnTT split the work

Rattle compiles to x86-64 Linux via Bazel, while its contract and proof layer runs on **AnTT** (a Rust implementation of Cartesian cubical type theory). Since AnTT builds natively on macOS and Linux, each crate under `kernels/<id>/` carries both:

1. **The Bazel Rattle crate** (`MODULE.bazel`, `BUILD.bazel`, `Dockerfile.x86_64`, `src/lib.rt`, `specs/Lib.antt`, `proofs/Invariants.antt`, `proofs/Lib.antt`) for x86-64 Linux builds.
2. **A standalone AnTT verification package** (`verify/antt-project.json`, `verify/src/Lib.antt`) checked live by the local `antt` binary.

`meta.json` ties the two together by recording line spans between `.rt` clauses and `.antt` theorems, tunable constants, fault mutations, and `antt nf` probe templates.

## Backend flow (`web/src/lib/`)

- **`paths.ts`** resolves the project root, `kernels/`, `data/`, and the `antt` binary (honoring `CALIPER_ANTT_BIN`, `CALIPER_ANTT_STD`, and `CALIPER_ANTT_NATIVE` if set).
- **`antt-runner.ts`** shells out via Node's `execFile` (no shell parsing) with a 45s timeout and `--no-cache` so every verdict is freshly checked by the kernel. Buffer checks, fault mutations, and `antt nf` evaluations run inside short-lived temp directories and clean up on exit.
- **`kernel-store.ts`** reads crate files, computes the unfolding dependency graph from `meta.json`, and keeps policy constants synchronized between `src/lib.rt` and `verify/src/Lib.antt`.
- **`audit-store.ts`** appends every check, mutation, evaluation, synthesis, and certificate extraction to `data/audit-ledger.json` using atomic temp-file renames.
- **`crate-bundler.ts`** streams a `.tar.gz` archive of any crate (excluding `meta.json` and caches) for x86-64 Linux compilation.

## Frontend structure (`web/src/`)

- **`app/page.tsx`** is a Server Component that loads initial crate summaries, active crate files, toolchain status, and the audit ledger before hydrating `CaliperConsole`.
- **`hooks/useCaliperWorkspace.ts`** owns client state, keyboard shortcuts (`⌘K`, `⌘↵`, `⌘1`–`⌘5`), and API orchestration via `lib/caliper.api.ts`.
- **`components/`** splits cleanly into `shell/` (top rail, crate registry, command palette), `workbench/` (linked editor, contract inspector, unfolding SVG), `views/` (evaluator, mutations, certificates, audit ledger), and `ui/` (shared primitives).
