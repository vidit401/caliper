# Security

## Important scope note

Caliper runs **Anthropic's Rattle and AnTT**, both of which are unaudited research previews. Do not treat verdicts from this workbench as a production security audit.

In addition, Caliper is designed as a **local developer tool**:
- API routes execute the local `antt` binary and `tar` via `execFile`.
- The **Save & verify** and **Synthesize & prove** actions write directly to files under `kernels/`.

Do not deploy Caliper directly to the public internet without adding authentication, network isolation, and ephemeral sandboxing around file writes and `antt` processes.

## Reporting a vulnerability

If you find a security issue in Caliper itself (such as path traversal, command injection, or unsafe archive handling), please open a private security advisory on GitHub rather than a public issue, and include reproduction steps.
