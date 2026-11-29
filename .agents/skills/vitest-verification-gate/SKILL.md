---
name: vitest-verification-gate
description: The mandatory verify loop and required test coverage for engine batches: run tsc + vitest + the self-play invariant harness before any commit and never silence a failure. Load before committing engine work or fixing a failing test.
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
5. `npm run selfplay` — must finish with **0 violations** in the invariant
   report (gameplay batches).
6. Fix failures (do not skip/only/silence tests to "unblock").
7. Commit / update status.
8. Only then advance to the next batch.

## Required suites — cube engine
- **Faces**: right-handedness (`right × up === normal`) for all 6 faces.
- **Transitions**: all 24 cardinal entries match the `cube-topology-rules` table.
- **Round-trip invariant**: for all 24 entries, the reverse transition returns
  the original square with the opposite direction.
- **Corner blocking**: all 8 cube corners block diagonal movement by default.

## Required suites — gameplay
- **Win pipeline** (`win.test.ts`): king capture → kingdom `WON`; the
  already-`WON` battle-King branch changes nothing; 4-of-6 win; every 3-3
  tie-break mode (`DRAW`, `SUDDEN_DEATH_FIRST_KING`, `SUDDEN_DEATH_ALL_KINGS`)
  including the 0-Kings immediate-loss and both-zero-draw rules; no-moves →
  draw; cooldown trigger on kingdom win.
- **Top/Bottom entry/exit rules** (`movement.test.ts`, `movegen.test.ts`):
  own-side only until unlock (Black rows 0-1, White rows 6-7); the other side
  opens after 14 board moves / 80 total plies; knight middle rows 3-5 until the
  unlock, then edge rows; backward-capture lock until both colours have a piece
  on Top/Bottom.
- **Cooldown + exceptions** (`cooldown.test.ts`, `win.test.ts`): 5-cycle
  default, Pawn/King guest exception, cooled pieces still capturable, per-cycle
  decrement.
- **Self-play invariants** (`selfplay.test.ts` + `npm run selfplay`):
  piece-count conservation, unique ids, no cross-side entry/exit before unlock,
  no knight edge entry before unlock, no backward capture before both colours,
  cooldown respected, monotonic kingdom counters, consistent win transitions —
  asserted every ply with 0 violations.

## Hard rules
- Never commit with a red `typecheck` or `test`.
- Never use `.skip`, `.only`, or a disabled assertion to get green.
- A gameplay commit must also have `npm run selfplay` at 0 violations.
