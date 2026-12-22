# Caliper

A local workbench for writing, proving, and fault-testing [Rattle](https://github.com/anthropics/rattle) policy kernels using Anthropic's live **AnTT** proof checker.

I built Caliper because working with Rattle and AnTT from the command line makes it hard to see how `.rt` function contracts map to `.antt` theorems, what happens when a policy constant drifts past a proof bound, or whether a contract actually catches real bugs instead of passing vacuously. Everything in the UI runs directly against a real local `antt` binary, with no mocked verdicts or fake timings.

## What you can do with it

- **Inspect & edit linked contracts:** View Rattle `.rt` contracts side-by-side with their `AnTT` proofs. Clicking a `requires`/`ensures` clause jumps straight to its theorem and highlights what it unfolds. Switch to **Live edit** to tweak proofs, insert a `?goal_probe` hole, or run `antt check --allow-holes`.
- **Synthesize policy constants:** Adjust numbers like `MAX_FEE_BPS`, `DISCOUNT_CAP_BPS`, or `CLIFF_MONTHS` and re-prove immediately. Push a value past what the math allows (for instance, setting clearing fees above 10,000 bps) and watch `antt` reject the crate.
- **Evaluate terms symbolically:** Feed real inputs (transfers, invoice sizes, burst costs, tenant contexts, vesting dates) directly into `antt nf` to see the exact kernel normal form alongside the invariant check.
- **Inject adversarial faults:** Run 15 built-in mutations across the 5 crates (double-mint bugs, dropped tenant checks, bypassed cliffs) against `antt check` in isolated temp dirs to confirm every contract actually breaks when the implementation is sabotaged.
- **Extract certificates & export crates:** Pull self-contained proof terms via `antt print --standalone` with SHA-256 digests, or download any crate as a `.tar.gz` with its `BUILD.bazel`, `MODULE.bazel`, and `Dockerfile.x86_64`.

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

This does a sparse checkout of `antt/` from `anthropics/rattle` (skipping Mathlib) into `toolchain/rattle-upstream/` and compiles the `antt` binary. On macOS it passes `--config tools/cfg/any-unix.toml` automatically. First build takes roughly 4–5 minutes.

Already have `antt` built elsewhere? Skip the script and set `CALIPER_ANTT_BIN`, `CALIPER_ANTT_STD`, and `CALIPER_ANTT_NATIVE` in `web/.env.local` (see [`.env.example`](.env.example)).

### 2. Verify all 5 crates and 15 faults from the CLI

```bash
./scripts/verify-kernels.sh
```

You should see all 5 crates pass (`exit 0`) and all 15 adversarial mutations get caught (`exit 1`).

### 3. Run the workbench

```bash
cd web
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Shortcuts: `⌘K` opens the command palette, `⌘↵` checks the active crate, and `⌘1`–`⌘5` jump between crates.

## Repo layout

```text
kernels/          Five Rattle crates (src/lib.rt, specs/, proofs/, verify/, Bazel + Dockerfile)
scripts/          setup-antt.sh and verify-kernels.sh
web/              Next.js App Router workbench and local AnTT API routes
docs/             Short architecture notes
```

See [`docs/architecture.md`](docs/architecture.md) if you want to dig into how the backend invokes `antt`, how parameter synthesis stays in sync across `.rt` and `.antt`, and how the audit log works.

## Caveats & limitations

- **macOS vs x86-64 Linux:** `antt` compiles and runs natively on macOS and Linux, so all proof checking, type probing, `antt nf` evaluation, mutation testing, and standalone certificate extraction work locally on Apple Silicon or x86-64. Full Rattle binary compilation (`rattle` to x86-64 Linux ELF) requires an x86-64 Linux host with AVX2 and Bazel. Use the exported crate tarball and its `Dockerfile.x86_64` for that step.
- **Research preview upstream:** Anthropic released Rattle and AnTT as unmaintained, unaudited research previews. Don't rely on this for production security or compliance sign-off.
- **Local-only tool:** The web server writes edits to `kernels/` and invokes local binaries. Run it locally for development; don't expose it straight to the public internet without auth and sandboxing.

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
