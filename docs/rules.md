# Game Rules — Kingdoms (canonical)

Canonical gameplay rules for "Kingdoms" cube chess. The pure-TypeScript engine
(`src/engine/game`) implements these rules; tunable values live in
`src/engine/game/config.ts` and are called out below as **config defaults**.

## Topology
- 6 kingdoms: one 8×8 board per cube face — North, South, East, West, Top,
  Bottom.
- The four side kingdoms form **the belt**, a ring that wraps horizontally:
  `north → east → south → west → north` (an 8-row × 32-column cylinder).
- **Top and Bottom are playable 8×8 kingdoms** — not separate mini-games. They
  host full armies and connect to the belt through their edges under the
  entry/exit rules below.
- Cross-face stepping follows `docs/topology.md` (the 24 cardinal transitions;
  diagonals across the 8 cube corners are blocked by default, configurable).

## Starting layout — 12 Kings (resolved)
- Every kingdom hosts **both colours** with a standard army, one King each:
  **12 Kings total**.
- Each King's `homeKingdomId` = the kingdom it starts on. That is the kingdom
  whose point it defends, wherever it later travels.

## Players & turns
- 2 players (local pass-and-play or bot), White vs Black; state is
  JSON-serializable for future save/load and network play.
- 1 turn = 1 move anywhere on the cube. 1 turn cycle = 1 White turn + 1 Black
  turn (2 plies).

## Movement
Standard chess pieces with cube rules:

- **Rook / Queen**: slide orthogonally; on the belt they slide across the seams
  between kingdoms (ring wrap).
- **Bishop**: slides diagonally and keeps its square colour while wrapping
  around the belt.
- **King**: one orthogonal/diagonal step, including across a seam.
- **Knight**: standard L-jump, including across the seam (it jumps the ring),
  and into Top/Bottom under the knight entry rule below.
- **Pawn**: advances one square (two from its start rank) straight ahead within
  its kingdom; captures diagonally, including **wrap captures** across the seam;
  promotes on the far rank.
- **Castling**: standard — unmoved King + Rook, empty path, King not in,
  through, or into check.
- **En passant**: standard — the double-stepped pawn may be captured for exactly
  one reply.
- **Promotion**: chooser — Queen / Rook / Bishop / Knight.

## Top/Bottom entry & exit
Both colours may enter **either** Top or Bottom. Until a kingdom unlocks, a
piece may only land on its **own starting rows** of that face:

- **Black side**: ranks 7-8 (rows 0-1). **White side**: ranks 1-2 (rows 6-7).
- **Unlock**: 14 moves made in that kingdom **or** 80 total plies, whichever
  comes first (**config defaults**) — after the unlock any row is open.
- Exits mirror this: before the unlock a piece leaving Top/Bottom may only step
  onto its own starting rows of the belt; after the unlock any row is allowed.
- Pawns never enter Top/Bottom.

**Knight exception**: Knights may enter Top/Bottom only on the **middle rows
3-5** until the same 14/80 unlock; after it, the edge rows open too. This
applies on both entry sides, so an early Knight cannot drop onto an edge rank.

**Backward-capture lock**: until **both colours have at least one piece on
Top/Bottom**, a piece on Top/Bottom may not capture "backwards" out of the face
onto the belt (non-capturing exits are unaffected).

## Lock Rule
Configurable (`lockRuleEnabled`). With it enabled, a cross-kingdom move
requires **≥1 move already made inside both the leaving and the entering
kingdom**. The UI demo disables it.

## Capturing Kings & winning a kingdom
- **No check / checkmate** anywhere in the game.
- Kingdoms start `CONTESTED`. Capturing the enemy King homed on a kingdom wins
  **that kingdom's** point (`capturedKing.homeKingdomId`) — where the capture
  happens is irrelevant. State → `WON`, winner recorded.
- A King whose kingdom is already `WON` becomes a **battle piece**: it roams
  freely, and capturing it changes nothing (no point is re-awarded).

## Post-win cooldown
- When a kingdom is won, all pieces originating from it
  (`originKingdomId === wonKingdomId`) get a cooldown of **5 turn cycles
  (10 plies)** — **config default** (`cooldownCycles`).
- **Exception**: Pawns and Kings currently **guests on other boards** do not
  get the cooldown.
- Pieces on cooldown cannot move, but **can still be captured**.

## Winning the game & 3-3 tie-break
- First to **4 of 6** kingdoms wins.
- If the score reaches **3-3**, the pre-chosen tie-break mode applies:
  - `DRAW` — the game is a draw.
  - `SUDDEN_DEATH_FIRST_KING` — first to capture any remaining enemy King wins.
  - `SUDDEN_DEATH_ALL_KINGS` — first to eliminate all remaining enemy Kings
    wins. A player with **0 Kings** at the moment of 3-3 loses immediately
    (draw if both have 0).
- A side with **no legal moves** on its turn = **draw** (there is no checkmate
  concept).

## Config defaults
| Value | Default | Meaning |
|---|---|---|
| `KNIGHT_EDGE_UNLOCK_BOARD_MOVES` | 14 | moves inside a Top/Bottom kingdom before its edge rows open |
| `KNIGHT_EDGE_UNLOCK_TOTAL_PLIES` | 80 | total plies before the edge rows open (whichever first) |
| `cooldownCycles` | 5 | post-win cooldown in full turn cycles |
| `lockRuleEnabled` | `true` | ≥1 move in a kingdom before crossing (UI demo: `false`) |
| `cornerDiagonalsBlocked` | `true` | diagonals blocked at the 8 cube corners |
| `pawnContinuesStraight` | `true` | a pawn crossing faces keeps its entry direction |
| `tieBreakerMode` | `DRAW` | 3-3 tie-break mode |

The legacy `isolatedFaces: ['top','bottom']` config field no longer describes
gameplay — Top/Bottom follow the entry/exit rules above.
