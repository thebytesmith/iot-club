# Contributing

Rules: [AGENTS.md](../AGENTS.md) · Local setup: [README.md](../README.md#local-setup)

## Workflow (`protect-main`)

1. Branch from `main`: `git checkout -b feat/<name>` (never push directly to `main`).
2. Commit with Conventional Commits: `<type>(<scope>): <short description>`.
3. Run pre-PR checks:
   ```bash
   pnpm --filter @iot-club/shared build && pnpm -r typecheck && pnpm -r lint && pnpm -r test && pnpm -r build && npx knip
   ```
4. Open a PR → wait for CI → **Squash and merge** → delete branch.
