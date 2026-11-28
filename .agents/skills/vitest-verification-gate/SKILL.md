---
name: vitest-verification-gate
description: The mandatory verify loop and required test coverage for engine batches: run tsc + vitest before any commit and never silence a failure. Load before committing engine work or fixing a failing test.
---

# Vitest Verification Gate

## When to use
Before any git commit that touches `src/engine`; on any failing test; before
advancing past a User QA gate.

## Verify loop (per batch)
1. Load the relevant skill(s).
2. Implement.
3. `npm run typecheck` — must be green.
4. `npm test` — must be green.
5. Fix failures (do not skip/only/silence tests to "unblock").
6. Commit / update status.
7. Only then advance to the next batch.

## Required suites (current scope)
- **Faces**: right-handedness (`right × up === normal`) for all 6 faces.
- **Transitions**: all 24 cardinal entries match the `cube-topology-rules` table.
- **Round-trip invariant**: for all 24 entries, the reverse transition returns
  the original square with the opposite direction.
- **Corner blocking**: all 8 cube corners block diagonal movement by default.

## Required suites (later, after the QA gate — gameplay)
- Lock rule (entry/exit requires ≥1 move inside a kingdom) when enabled.
- King-capture → kingdom-win logic, including the "already WON" branch.
- Post-win cooldown (5 cycles) and the Pawn/King guest exception.
- 3-3 tie-breaker modes (`DRAW`, `SUDDEN_DEATH_FIRST_KING`,
  `SUDDEN_DEATH_ALL_KINGS`), including the 0-kings immediate-loss rule.

## Hard rules
- Never commit with a red `typecheck` or `test`.
- Never use `.skip`, `.only`, or a disabled assertion to get green.
- Stop at User QA gates; do not implement gameplay before the visible rotatable
  cube passes User QA.
