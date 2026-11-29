# Kingdoms — Cube Chess

Multi-platform Cube Chess. Six 8×8 "Kingdom" boards mapped to the faces of a cube.

## Stack

- **Engine**: pure TypeScript (strict, zero DOM/CSS) + Vitest.
- **View**: Vite + TypeScript + CSS 3D transforms (`perspective`, `preserve-3d`,
  `translateZ`, `rotateX`, `rotateY`). No WebGL/Three.js.
- **Portability**: `base: './'` keeps the build self-contained for later
  Capacitor (Android/iOS) and Tauri (desktop) wrapping without engine changes.

## Commands

```bash
npm install
npm run dev          # dev server (default http://localhost:5173)
npm run typecheck    # strict TS across app + DOM-free engine configs
npm test             # Vitest (node env for engine)
npm run build        # typecheck + production build
```

## Hard Gate

No gameplay work starts until a **visible, rotatable CSS 3D cube** with 6 empty
8×8 boards renders and passes **User QA** (see `WORKFLOW.md`).

## Art & fonts

- **Piece art is original**: hand-drawn SVG silhouettes in
  `src/ui/game/pieceIcons.ts` (6 pieces, one `100×100` viewBox, `currentColor`
  so White/Black share the same icon). No third-party artwork, icon packs or
  font files are used, so the pieces are fully owned and safe for commercial
  distribution. The **knight** is a silhouette traced from the project owner's
  reference photo (rearing horse) rather than drawn from scratch — if that
  reference is not owned/licensed, redraw the same pose before a commercial
  release to avoid it being a derivative work.
- **UI text uses the system font stack** (`system-ui, -apple-system, …`) — no
  embedded webfonts to license. Swap in an OFL brand font later if desired.

## License

**Proprietary — All Rights Reserved.** The game, its source, art and name are
not open source; see [`LICENSE`](LICENSE). The repo is meant for viewing /
portfolio evaluation, with showcase access on request.

- **Monetisation (ads, selling the app) is reserved to the copyright holder.**
  Do not use MIT/Apache/GPL for the app if you intend to sell it — permissive
  licences let anyone clone and monetise it.
- If you later want the source publicly visible as a portfolio, switch to a
  **source-available** licence such as *PolyForm Noncommercial 1.0.0* or
  *FSL-1.1* (both keep commercial rights with you).

## Layout

- `src/engine/` — pure engine (cube topology + rotation now; gameplay later).
- `src/ui/` — CSS 3D cube and 2D board presentation.
- `.agents/skills/` — reusable agent skills.
- `WORKFLOW.md` — task breakdown, QA gates, commit checkpoints, change log.
