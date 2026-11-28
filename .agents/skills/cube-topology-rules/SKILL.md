---
name: cube-topology-rules
description: Canonical Kingdoms cube-face orientations, the 24 directed cardinal edge transitions, diagonal corner blocking, and the round-trip/rotation invariants for the pure-TS cube engine. Load before touching src/engine/cube or writing edge-wrap/corner tests.
---

# Cube Topology Rules

## When to use
Any task that creates or edits `src/engine/cube/` (`faces.ts`, `transitions.ts`,
`rotation.ts`) or writes tests for edge wrapping, direction rotation, or corner
blocking.

## Single source of truth
`FACE_ORIENTATIONS` in `src/engine/cube/faces.ts` is the only authority for both
the transition table and the UI's CSS transforms. Never duplicate or rename a
face. Face ids are exactly `north | south | east | west | top | bottom`.

## Invariants (must hold, or the edit is wrong)
1. **Right-handedness**: for every face, `right × up === normal` (cross product).
2. **24 cardinal entries**: exactly one transition per `(face, cardinalDirection)`;
   no duplicates, no gaps.
3. **Round-trip**: `transition(F, s, d) = (G, s′, d′)` ⇒
   `transition(G, s′, opposite(d′)) = (F, s, opposite(d))`. The square returns
   exactly; the direction is the *opposite* of the original.
4. **Direction rotation is NOT identity** on edges involving Top/Bottom with
   East/West/South (see table). Do not "simplify" a transition to preserve
   direction — that breaks straight-line continuity across a 90° edge.
5. **Corner diagonals blocked by default**: a diagonal move crossing a 3-face
   vertex returns `null` (blocked). Controlled by `cornerDiagonalsBlocked`.

## Reference table (implement verbatim)
`UP` = decreasing row (toward row 0); `RIGHT` = increasing col (toward col 7).
"Entry" lists the boundary line of `toFace`; "Order" is cell index mapping
(same = identity, reversed = `7 − i`); `rotDir` is the new direction.

| From → To | Entry | Order | rotDir |
|---|---|---|---|
| north UP → top | row 7 | col same | UP |
| top DOWN → north | row 0 | col same | DOWN |
| north DOWN → bottom | row 0 | col same | DOWN |
| bottom UP → north | row 7 | col same | UP |
| north RIGHT → east | col 0 | row same | RIGHT |
| east LEFT → north | col 7 | row same | LEFT |
| north LEFT → west | col 7 | row same | LEFT |
| west RIGHT → north | col 0 | row same | RIGHT |
| top RIGHT → east | row 0 | col = 7−row | DOWN |
| east UP → top | col 7 | row = 7−col | LEFT |
| top LEFT → west | row 0 | col = row | DOWN |
| west UP → top | col 0 | row = col | RIGHT |
| bottom RIGHT → east | row 7 | col = row | UP |
| east DOWN → bottom | col 7 | row = col | LEFT |
| bottom LEFT → west | row 7 | col = 7−row | UP |
| west DOWN → bottom | col 0 | row = 7−col | RIGHT |
| east RIGHT → south | col 0 | row same | RIGHT |
| south LEFT → east | col 7 | row same | LEFT |
| west LEFT → south | col 7 | row same | LEFT |
| south RIGHT → west | col 0 | row same | RIGHT |
| top UP → south | row 0 | col = 7−col | DOWN |
| south UP → top | row 0 | col = 7−col | DOWN |
| bottom DOWN → south | row 7 | col = 7−col | UP |
| south DOWN → bottom | row 7 | col = 7−col | UP |

## Conventions
- Files: `src/engine/cube/{faces,transitions,rotation}.ts`, co-located `*.test.ts`.
- Tests use `test.each` over the full table; assert the round-trip invariant for
  every one of the 24 entries, right-handedness for all 6 faces, and blocking at
  all 8 corners.
