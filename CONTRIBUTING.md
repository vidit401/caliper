# Contributing

Contributions are welcome, especially new Rattle policy crates, tighter proofs, better AnTT diagnostic parsing, or UI polish.

## Adding a new crate

1. Copy an existing folder under `kernels/` (for example `kernels/rate_limiter`).
2. Write your Rattle contracts in `src/lib.rt`, specs in `specs/Lib.antt`, proofs in `proofs/`, and standalone AnTT verification suite in `verify/src/Lib.antt`.
3. Update `meta.json` with:
   - `clauses`: line ranges linking `src/lib.rt` contracts to `verify/src/Lib.antt` theorems.
   - `parameters`: tunable constants kept in sync between `.rt` and `.antt`.
   - `mutations`: at least 3 realistic bugs that break your proofs.
   - `evaluator`: sample inputs and `antt nf` expressions.
4. Run the full verification check:

```bash
./scripts/verify-kernels.sh
```

Every crate must pass `antt check --no-cache` with zero holes, and every fault mutation must be refused (`exit != 0`).

## Working on the web app

```bash
cd web
pnpm install
pnpm typecheck
pnpm lint
pnpm build
```

Keep server-side `antt` calls in `web/src/lib/antt-runner.ts` using `execFile` (never shell string interpolation), and keep UI components free of direct `fetch` calls. Put API calls in `web/src/lib/caliper.api.ts`.

## Pull requests

Keep PRs focused. If you change UI layout or add a view, test it at both desktop (`1440x900`) and mobile widths and include a screenshot in the PR description.
