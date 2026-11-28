# Game Rules — Guidelines (DEFERRED)

> These are the **general direction** for gameplay. They are **not implemented
> yet** — the current work scope is the cube engine + UI + controls, which ends
> at the User QA gate. Reopen this file when Phase 5 (gameplay) begins, and
> finalize the open question at the bottom first.

## Topology
6 standard 8×8 boards ("Kingdoms") on the 6 cube faces (Top, Bottom, North,
South, East, West). Piece movement crosses board edges onto adjacent Kingdoms
per `docs/topology.md`.

## Players & turns
2-player local pass-and-play (White vs Black), serializable state for future
network/save-load. 1 turn = 1 single move anywhere on the cube. 1 turn cycle =
1 White turn + 1 Black turn (2 plies).

## Winning a Kingdom (no checks)
- No check/checkmate. Each King has a permanent `homeKingdomId`. Kingdoms start
  `CONTESTED`.
- When any King is captured: look up `capturedKing.homeKingdomId`.
  - If `CONTESTED` → opponent permanently wins that Kingdom's point (the Kingdom
    where the King died as a guest is unaffected), state → `WON`, and the
    5-cycle cooldown triggers for pieces originating from that Kingdom.
  - If already `WON` → King removed without changing owner/point.
- A player's winning King then acts as a battle piece (can roam the cube, can be
  captured later without losing the already-won point).

## Winning the game & 3-3 tie-breaker
- First to win a majority of Kingdoms (4 of 6) wins.
- If the score reaches 3-3, a pre-chosen tie-breaker applies:
  - `DRAW` — tie.
  - `SUDDEN_DEATH_FIRST_KING` — first to capture any remaining enemy King wins.
  - `SUDDEN_DEATH_ALL_KINGS` — first to eliminate all remaining enemy Kings wins;
    a player with 0 Kings at the moment of 3-3 loses immediately (draw if both
    have 0).

## Inter-Kingdom movement
- Lock rule (default): pieces cannot leave/enter a Kingdom until ≥1 move has been
  made inside it. Configurable.
- Corner diagonals (default): diagonals blocked at the 8 cube corners.
  Configurable.
- Pawn orientation (default): a pawn crossing onto a new Kingdom continues
  straight along its entry direction. Configurable.

## Post-win cooldown
- When a Kingdom is won, all pieces with `originKingdomId === wonKingdomId`
  (including guests on other boards) get a 5-turn-cycle cooldown (10 plies).
- **Exception**: Pawns and Kings currently guests on other boards do NOT get it.
- Pieces on cooldown can still be captured. (Configurable.)

## ⚠️ Open question (resolve before Phase 5 gameplay)
The rules make "first to 4 of 6" and "3-3" both reachable, but the natural
"3 kingdoms per player, one King each" reading caps a player at 3 enemy King
captures, making 4-of-6 unreachable. Options to decide:

1. **Both players in all 6 kingdoms (12 Kings)** — each kingdom hosts both sides,
   one King each; keeps 4-of-6, 3-3, and sudden-death consistent.
2. **One side per kingdom (3 vs 3, 6 Kings)** — treat the win as "capture all 3
   enemy Kings" (4-of-6 becomes unreachable).
3. A different initial layout the designer specifies.

Also to finalize: initial army per kingdom, pawn promotion on a cube, and which
3 kingdoms each player owns under option 2.

## Rule adjustments (in progress — observed from the visual topology)

After seeing the cube topology in the UI, the designer flagged flaws to fix.
Current adjustments (captured as config, not hard-coded):

- **Inter-kingdom movement is limited to the four side kingdoms** (North, South,
  East, West) — the "belt". Only pieces on those faces may cross onto adjacent
  kingdoms.
- **Top and Bottom are self-contained**: their pieces stay on their own board and
  they play a **separate mini-game**. Cross-face logic for Top/Bottom is
  intentionally not wired yet (to be defined later).
- Encoded in `src/engine/game/config.ts` as
  `DEFAULT_CONFIG.interKingdomFaces = ['north','south','east','west']` and
  `DEFAULT_CONFIG.isolatedFaces = ['top','bottom']`.
- Open item (Phase 5): the exact movement/rotation rule used when a piece crosses
  between the side kingdoms, and whether the "belt" is a ring or another shape.
- Further rule changes pending; the engine is config-driven so rules can be
  refined without touching UI code.
