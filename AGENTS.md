# AGENTS.md — Working Rules for Antigravity

## Workflow Discipline
1. **Read `SPEC.md` first** before proposing architecture or writing code.
2. **Plan before coding:** For any new feature or milestone, present a short implementation plan and wait for user approval before modifying files.
3. **One milestone at a time:** Implement changes incrementally. Do not scaffold the entire application in one pass unless explicitly asked.
4. **Keep diffs focused:** Only modify files relevant to the current task. Avoid unrelated refactors.

## Architecture & Coding Standards
- **Strict separation of concerns:** Keep all mathematical logic (`Simplex`, matrix operations, 2D polygon geometry, export formatters) inside `src/core/` with zero React or DOM imports.
- **Strict TypeScript:** Avoid `any`. Define explicit interfaces for LP models, tableaux, solver results, and 2D geometry objects.
- **Floating-point safety:** Use a shared `EPSILON = 1e-9` constant for numerical comparisons and zero-checks. Format displayed numbers cleanly (e.g., avoid `-0` or `2.0000000000004`).
- **Modular components:** Keep React components small, typed, and focused on presentation and state wiring.

## Testing & Verification
- **Test-driven core:** Every solver and geometry function in `src/core/` must include Vitest unit tests covering standard cases and edge cases (infeasible, unbounded, zero coefficients, degenerate pivots, negative RHS).
- **Mandatory checks:** Run `npm test` and `npm run build` after completing each milestone and fix all failures before reporting completion.
- **Browser check:** For UI milestones, verify the running app in the browser to confirm layout, interactivity, and zero console errors.

## Git & Safety Rules
- **No autonomous pushes:** Never run `git push`, `git push --force`, `git reset --hard`, or delete files outside the workspace without explicit approval.
- **Clean commits:** Do not run `git commit` automatically unless asked. After each verified milestone, propose a concise Conventional Commit message (e.g., `feat(core): implement two-phase simplex solver with tests`).
- **Honest documentation:** When writing or updating `README.md`, document only implemented and verified features.