# Caliper

A local open-source workbench for writing, proving, and fault-testing [Rattle](https://github.com/anthropics/rattle) policy kernels using Anthropic's live **AnTT** proof checker.

I built Caliper because working with Rattle and AnTT from the command line makes it hard to see how `.rt` function contracts map to `.antt` theorems, what happens when a policy constant drifts past a proof bound, or whether a contract actually catches real bugs instead of passing vacuously. Everything in the UI runs directly against a real local `antt` binary, with no mocked verdicts or fake timings.

## Two verification paths

Rattle targets x86-64 Linux and takes hours to bootstrap from source, whereas AnTT builds natively on macOS and Linux in a few minutes. Caliper is explicit about the difference between the two paths and tracks three separate status axes in the inspector:

1. **Native Rattle (MIR to x86-64):** Runs `bazel build //:<crate>` when an x86-64 Linux host with Bazel and a bootstrapped `rattle` binary is detected. On macOS or ARM hosts, Caliper marks this `x86-64 Linux only` instead of pretending it ran.
2. **Standalone AnTT (`antt check --no-cache`):** Runs Anthropic's cubical proof checker directly on `verify/src/Lib.antt` and records independent SHA-256 hashes of both `.rt` and `.antt`. If either file changes after a check, prior verdicts are marked `Stale`.
3. **Source / spec sync:** Structurally compares `src/lib.rt` and `verify/src/Lib.antt` (constants, struct/record fields, arithmetic operators, numeric literals, and branch conditions) on every check. If `src/lib.rt` diverges while `verify/src/Lib.antt` still passes, Caliper flags `Drifted` and refuses to show a green verified status. You can test this directly with the **Test .rt drift** button in the workbench.

## What you can do with it

- **Inspect & edit linked contracts:** View Rattle `.rt` contracts side-by-side with their `AnTT` proofs. Clicking a `requires`/`ensures` clause jumps straight to its theorem and highlights what it unfolds. Switch to **Live edit** to tweak proofs, insert a `?goal_probe` hole, test `.rt` drift, or run `antt check --allow-holes`.
- **Synthesize policy constants:** Adjust constants like `MAX_FEE_BPS`, `DISCOUNT_CAP_BPS`, or `CLIFF_MONTHS` and re-prove immediately across both `.rt` and `.antt` using atomic transactional writes. Push a value past what the math allows (for instance, setting clearing fees above 10,000 bps) and watch `antt` reject the crate.
- **Evaluate terms symbolically:** Feed real inputs (transfers, invoice sizes, burst costs, tenant contexts, vesting dates) directly into `antt nf` to see the exact kernel normal form alongside the invariant projection.
- **Inject adversarial faults:** Run 15 built-in mutations across the 5 crates (double-mint bugs, dropped tenant checks, bypassed cliffs) against `antt check` in isolated temp dirs to confirm every contract actually breaks when the implementation is sabotaged.
- **Extract certificates & export crates:** Pull self-contained proof terms via `antt print --standalone` with SHA-256 digests and source/spec provenance hashes, or download any crate as a `.tar.gz` with its `BUILD.bazel`, `MODULE.bazel`, and `Dockerfile.x86_64`.

## Included crates

All five live under [`kernels/`](kernels/) and ship with 6 proved theorems and 3 fault mutations each (30 theorems, 15 faults total):

| Crate | Domain | What it proves |
| --- | --- | --- |
| `clearing_ledger` | Treasury & settlement | Supply conservation, fee ceiling, reserve rollback, zero-transfer idempotency, exact escrow split |
| `tier_pricing` | Commercial billing | Discount cap, monotonic volume tiers, bounded net invoice, lossless commission split |
| `rate_limiter` | API quotas | Capacity clamp on refill, exact token debit, state preservation on rejection, request counter accounting |
| `rbac_gate` | Access control | Cross-tenant denial, revoked principal block, clearance floor, non-escalating delegation |
| `equity_waterfall` | Cap table & payouts | Pre-cliff zeroing, maturity vesting, grant ceiling, senior/junior exit-pool conservation |

## Quick start

You'll need **Rust (`rustup`)**, **Node.js 20+**, **pnpm**, and **git**.

### 1. Fetch and build AnTT

```bash
./scripts/setup-antt.sh
```

This does a sparse checkout of `antt/` from `anthropics/rattle` (skipping Mathlib) into `toolchain/rattle-upstream/` and compiles the `antt` binary. On macOS it passes `--config tools/cfg/any-unix.toml` automatically. First build takes roughly 4 to 5 minutes.

Already have `antt` built elsewhere? Skip the script and set `CALIPER_ANTT_BIN`, `CALIPER_ANTT_STD`, and `CALIPER_ANTT_NATIVE` in `web/.env.local` (see [`.env.example`](.env.example)).

### 2. Verify all 5 crates and 15 faults from the CLI

```bash
./scripts/verify-kernels.sh
```

You should see all 5 crates pass (`exit 0`) and all 15 adversarial mutations get caught (`exit 1`).

### 3. Run tests and start the workbench

```bash
cd web
pnpm install
pnpm test
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Shortcuts: `⌘K` opens the command palette, `⌘↵` checks the active crate, and `⌘1` to `⌘5` jump between crates.

## Repo layout

```text
kernels/          Five Rattle crates (src/lib.rt, specs/, proofs/, verify/, Bazel + Dockerfile)
scripts/          setup-antt.sh and verify-kernels.sh
web/              Next.js App Router workbench, local AnTT/Rattle runners, and unit tests
docs/             Architecture notes
```

See [`docs/architecture.md`](docs/architecture.md) for how the backend invokes `antt`, checks `.rt`/`.antt` drift, handles transactional writes, and manages read-only or token-gated setups.

## Caveats & limitations

- **Standalone AnTT vs native Rattle:** Standalone `antt` proves `verify/src/Lib.antt`; Caliper's structural drift checker catches constant, struct, literal, operator, and branch divergences against `src/lib.rt`, but full semantic equivalence down to x86-64 machine code requires running the native Rattle Bazel build on x86-64 Linux.
- **Research preview upstream:** Anthropic released Rattle and AnTT as unmaintained, unaudited research previews. Do not rely on this for production financial or security sign-off.
- **Local-first design:** By default, saving edits or synthesizing constants writes under `kernels/`. Set `CALIPER_READ_ONLY=true` and/or `CALIPER_API_TOKEN` if you share an instance on a team network (see [`SECURITY.md`](SECURITY.md)).

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
