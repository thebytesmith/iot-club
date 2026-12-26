## Summary
<!-- Briefly describe what changed and why. -->

## Type of Change
- [ ] `feat`: New feature
- [ ] `fix`: Bug fix
- [ ] `refactor`: Code restructuring without behavior change
- [ ] `docs` / `chore`: Documentation or tooling

## Pre-PR Checklist
- [ ] Rebuilt `@iot-club/shared` (`pnpm --filter @iot-club/shared build`) if `packages/shared/src/` changed
- [ ] Verified mobile (`375px`) and desktop (`1280px`+) layouts with zero horizontal overflow (for UI changes)
- [ ] Ran `pnpm -r typecheck && pnpm -r lint && pnpm -r test && pnpm -r build` and `npx knip` with zero errors
