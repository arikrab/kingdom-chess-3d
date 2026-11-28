---
name: css3d-board-ui
description: Build the CSS 3D cube (6 faces of 2D 8x8 boards), drag-to-rotate, and face snap/focus using perspective/preserve-3d/translateZ/rotateX/rotateY — no WebGL/Three.js. Load before any work in src/ui/cube or cube.css.
---

# CSS 3D Board UI

## When to use
Any work in `src/ui/cube/` (CubeScene, FaceBoard, CubeControls, cube.css), or any
change to cube rotation/placement.

## Hard rules
1. **No WebGL / Three.js / 3D piece models.** 2D boards + CSS 3D transforms only.
2. **Cube container**: parent has `perspective`; the cube wrapper has
   `transform-style: preserve-3d`.
3. **Six faces**, absolutely positioned, each `width = height = faceSize` and
   placed with `rotate*(…) translateZ(H)` where `H = faceSize / 2`.

## Face placement (single source of truth)
| face   | transform |
|--------|-----------|
| north  | `translateZ(H)` |
| south  | `rotateY(180deg) translateZ(H)` |
| east   | `rotateY(90deg) translateZ(H)` |
| west   | `rotateY(-90deg) translateZ(H)` |
| top    | `rotateX(-90deg) translateZ(H)` |
| bottom | `rotateX(90deg) translateZ(H)` |

## Snap-to-front (container rotation)
| face   | rotateX | rotateY |
|--------|---------|---------|
| north  | 0       | 0       |
| south  | 0       | 180deg  |
| east   | 0       | −90deg  |
| west   | 0       | 90deg   |
| top    | 90deg   | 0       |
| bottom | −90deg  | 0       |

*(CSS sign conventions can invert; verify these two tables visually in User QA
and negate a sign if needed — the engine's `rotation.ts` is the source the UI
reads, so fix it in one place.)*

## Controls
- **Drag-to-rotate**: pointer/touch drag rotates the cube wrapper (`rotateY += dx·k`,
  `rotateX -= dy·k`); set `touch-action: none` to disable scroll during drag.
- **Snap/focus**: buttons (or keyboard 1–6 / arrow keys) animate the wrapper to a
  snap rotation; a minimap or face-label buttons work on mobile.
- **Optional**: wheel/pinch zoom (scale), slow auto-rotate toggle for QA.

## Face content
Each face is a crisp 2D 8×8 grid with a face label and rank/file coordinates.
Content must read correctly (row 0 top, col 0 left) when that face is front.

## Conventions
- Files: `src/ui/cube/{CubeScene,FaceBoard,CubeControls}.ts` + `cube.css`.
- `faceSize` is responsive (CSS variable), default ≈ 64px/square → 512px face,
  perspective ≈ 1200–1500px.
