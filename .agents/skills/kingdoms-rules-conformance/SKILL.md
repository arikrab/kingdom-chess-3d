---
name: kingdoms-rules-conformance
description: Canonical Kingdoms gameplay rules (12-Kings layout, belt wrap, Top/Bottom entry/exit, cooldown, 4-of-6 win, 3-3 tie-breaks) plus the checklist mapping each rule to its engine tests and the npm run selfplay invariant harness. Load before editing game rules, win/tie-break/cooldown code, or rules documentation.
---

# Kingdoms Rules Conformance

## When to use
Any task that changes gameplay rules or their documentation: win/tie-break/
cooldown logic, Top/Bottom entry-rule configuration, move generation, the
self-play harness, `docs/rules.md`, or this skill itself.

## Canonical rules
1. **Topology**: 6 kingdoms on the cube faces. The four side kingdoms
   (N/S/E/W) form a ring (`north → east → south → west`) with horizontal wrap
   (the belt); Top/Bottom are also playable 8×8 kingdoms.
2. **12-Kings layout**: every kingdom hosts White and Black, one King each;
   each King's `homeKingdomId` = its face.
3. **King capture → kingdom point**: capturing the enemy King homed on a
   kingdom wins that kingdom's point. A King whose kingdom is already `WON`
   becomes a battle piece (roams; capturing it changes nothing).
4. **Movement**: standard pieces; belt wrap (rook/queen/king/bishop slide
   across, knight L-jumps the seam, pawns advance + wrap captures); castling,
   en passant, promotion chooser (Queen/Rook/Bishop/Knight).
5. **Top/Bottom entry/exit**: both colours may enter either face; until a
   kingdom unlocks a piece may only land on its own starting rows of that face
   — Black ranks 7-8 (rows 0-1), White ranks 1-2 (rows 6-7); after the unlock
   (14 moves made in that kingdom OR 80 total plies, config defaults) any row
   opens. Exits mirror this on the belt.
6. **Knight exception**: Knights may enter Top/Bottom only on the middle rows
   3-5 until the same 14/80 unlock, after which edge rows open.
7. **Backward-capture lock**: no backward captures out of Top/Bottom onto the
   belt until both colours have at least one piece on Top/Bottom.
8. **Lock Rule**: configurable — ≥1 move inside a kingdom before crossing;
   the UI demo disables it.
9. **Win**: first to 4 of 6 kingdoms; no check/checkmate; a side with no legal
   moves = draw.
10. **3-3 tie-break**: `DRAW` / `SUDDEN_DEATH_FIRST_KING` /
    `SUDDEN_DEATH_ALL_KINGS` (0 Kings = immediate loss, both 0 = draw).
11. **Post-win cooldown**: 5 turn cycles (config default) for pieces
    originating from the won kingdom, EXCEPT Pawns and Kings currently guests
    on other boards; cooled pieces still capturable.

## Conformance checklist
| Rule | Verified where |
|---|---|
| Belt ring + wrap movement (slides, knight seam jump, pawn wrap capture) | `src/engine/game/movegen.test.ts`, `movement.test.ts` |
| Castling / en passant / promotion chooser | `movegen.test.ts`, `apply-move.test.ts` |
| Lock Rule | `movement.test.ts`, `apply-move.test.ts` |
| Top/Bottom own-side entry/exit until the 14/80 unlock | `movement.test.ts`, `movegen.test.ts` |
| Knight middle rows 3-5, edge rows after the 14/80 unlock | `movegen.test.ts` (regression: Ng8→Te1 edge grab) |
| Backward-capture lock until both colours on Top/Bottom | `movegen.test.ts` |
| King capture → kingdom `WON`; already-`WON` battle-King branch | `win.test.ts` |
| Cooldown 5 cycles + Pawn/King guest exception + cooled pieces capturable | `cooldown.test.ts`, `win.test.ts` |
| 4-of-6 win | `win.test.ts` |
| 3-3 tie-breaks incl. the 0-Kings rules | `tie-breaker.test.ts`, `win.test.ts` |
| No-moves → draw | `apply-move.test.ts`, `turn.test.ts` (`hasLegalMoves`) |
| Full-rule invariants over many plies | `selfplay.test.ts` + `npm run selfplay` |

`win.test.ts` and `selfplay.test.ts` land with the win-pipeline and self-play
harness batches; every rule above must have a green test in its mapped file
before that batch closes.

## Self-play invariants (must hold after every ply)
1. **Piece-count conservation** — a capture removes exactly one enemy piece
   (including en passant); promotion and castling keep the count.
2. **Unique ids** — no piece id appears twice or in two squares.
3. **No cross-side entry/exit** of Top/Bottom before the 14-board-moves /
   80-plies unlock.
4. **No knight edge-row entry** (rows 0-2 or 6-7) before the same unlock.
5. **No backward capture** out of Top/Bottom before both colours have a piece
   on Top/Bottom.
6. **Cooldown respected** — a cooled piece generates no moves; guest Pawns and
   Kings are exempt.
7. **Kingdom counters monotonic** — `movesMade` never decreases and increments
   exactly once per move made in the kingdom.
8. **Win transitions consistent** — a kingdom flips `CONTESTED → WON` exactly
   once with a fixed winner; game winner/status changes only via the win
   pipeline (4-of-6, 3-3 tie-break, or no-moves draw).

## How to verify
1. `npm run typecheck` — green.
2. `npm test` — green (all mapped suites above).
3. `npm run selfplay` — deterministic bot-vs-bot games on the full 192-piece
   standard position, ≥40 plies per difficulty; asserts every invariant and
   entry rule after every ply and prints a report. **0 violations** required.

Never `.skip`/`.only` a failing conformance test.

## Conventions
- Rule values are config defaults (`src/engine/game/config.ts`), never
  hard-coded in move logic.
- A rule change must update `docs/rules.md` and this checklist in the same
  change; a test change must keep every mapped suite green.
