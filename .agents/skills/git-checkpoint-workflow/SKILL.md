---
name: git-checkpoint-workflow
description: Atomic commit checkpoints, exact commit-message conventions, and the User QA gates (including the hard gate: no gameplay until the visible rotatable cube passes QA). Load before any commit or phase transition.
---

# Git Checkpoint Workflow

## When to use
Any commit, any User QA gate, any phase transition.

## Hard gate (non-negotiable)
**No gameplay work** (move execution, piece rules, cooldowns, turn cycles,
win/tie-breaker logic, interactive match flow) may start until a **visible
rotatable CSS 3D cube** with 2D 8×8 boards renders and **passes User QA**.

## Rules
1. Commit only after a verified batch: `npm run typecheck` + `npm test` green
   (engine), or User QA sign-off (UI gates).
2. Message format: `type(scope): summary` — types: `chore`, `docs`, `feat`,
   `test`, `fix`.
3. One logical change per commit; revert with `git revert` — never hand-patch
   around a checkpoint.
4. Record every QA gate in the commit message and in `WORKFLOW.md` status.
5. Update `WORKFLOW.md` "What Changed" log + phase status on each commit.

## Commit checkpoints (current scope)
1. `chore: scaffold strict TS + Vite + Vitest workspace`
2. `docs: add workflow, plan, topology/rules/architecture docs and agent skills`
3. `feat(engine): cube face orientations + edge transitions`
4. `test(engine): edge-wrap + rotation round-trip + corner-block tests`
5. `feat(ui): render rotatable CSS 3D cube with 6 empty 8x8 boards`
6. `feat(ui): drag-to-rotate + face snap/focus controls`
7. `chore(qa): USER QA GATE — visible rotatable cube sign-off`

After the gate, gameplay commits follow the Phase 4+ roadmap in `WORKFLOW.md`.
