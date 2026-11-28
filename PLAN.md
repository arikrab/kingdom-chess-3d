# Kingdoms — Execution Plan (condensed)

Status of the current work scope: **build the cube engine + CSS 3D UI + controls
first; no gameplay until User QA.**

## Principles
- Engine (`src/engine`) is pure TS, zero DOM/CSS; enforced by
  `tsconfig.engine.json` (no DOM lib) + `node`-env tests.
- Data-driven topology: a deterministic table for all 24 directed edges.
- Hard gate: visible rotatable CSS 3D cube → User QA → then gameplay.

## Phases (current scope)
| Phase | Deliverable | Gate |
|---|---|---|
| 0 | scaffold (git, npm, strict TS, Vite, Vitest) | tsc + vitest green |
| 1 | WORKFLOW.md, PLAN.md, docs, 5 agent skills | files present |
| 2 | pure cube engine: faces, 24-edge transitions, diagonals+corner block, rotation | unit tests |
| 3 | CSS 3D cube UI + drag-rotate + snap/focus | renders + rotates |
| **QA** | **visible rotatable cube — User sign-off** | **HARD** |
| 4+ | gameplay (deferred) | after QA |

## Verify loop (every batch)
load skill(s) → implement → `npm run typecheck` + `npm test` → stop at QA gate →
fix → commit → advance.

## Key references
- Edge transition table + face orientations: `docs/topology.md` and
  `cube-topology-rules` skill.
- Game rules (guidelines, deferred): `docs/rules.md`.
- Engine isolation / data flow: `docs/architecture.md`.
- Commit log + change log: `WORKFLOW.md`.
