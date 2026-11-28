# Cube Topology — Coordinate & Rotation Mapping

The engine models the cube as a unit cube centered at the origin with faces at
±1. Each face is an 8×8 board: `row 0` = face "top", `col 0` = face "left".

## Face orientations (single source of truth)

Local directions map to world axes via each face's `normal`, `up`, `right`
vectors, with the invariant `right × up === normal` (right-handed).

| face   | normal  | up      | right   |
|--------|---------|---------|---------|
| north  | (0,0,1) | (0,1,0) | (1,0,0) |
| south  | (0,0,-1)| (0,1,0) | (-1,0,0)|
| east   | (1,0,0) | (0,1,0) | (0,0,-1)|
| west   | (-1,0,0)| (0,1,0) | (0,0,1) |
| top    | (0,1,0) | (0,0,-1)| (1,0,0) |
| bottom | (0,-1,0)| (0,0,1) | (1,0,0) |

A cell `(r, c)` maps to a 3D point:
`u = -1 + (c + 0.5)/4`, `v = +1 - (r + 0.5)/4`, `point = normal + u·right + v·up`.

## Directions

- `UP` = decreasing row (toward row 0) = `+up` world.
- `DOWN` = increasing row = `-up`.
- `RIGHT` = increasing col (toward col 7) = `+right`.
- `LEFT` = decreasing col = `-right`.

## Cardinal edge transitions (24 directed)

`(face, direction)` → `(nextFace, entryLine, order, rotatedDirection)`.
`order`: `same` = identity index; `reversed` = `7 − i`.

| from | entry | order | rotDir |
|---|---|---|---|
| north UP | top row 7 | col same | UP |
| top DOWN | north row 0 | col same | DOWN |
| north DOWN | bottom row 0 | col same | DOWN |
| bottom UP | north row 7 | col same | UP |
| north RIGHT | east col 0 | row same | RIGHT |
| east LEFT | north col 7 | row same | LEFT |
| north LEFT | west col 7 | row same | LEFT |
| west RIGHT | north col 0 | row same | RIGHT |
| top RIGHT | east row 0 | col = 7−row | DOWN |
| east UP | top col 7 | row = 7−col | LEFT |
| top LEFT | west row 0 | col = row | DOWN |
| west UP | top col 0 | row = col | RIGHT |
| bottom RIGHT | east row 7 | col = row | UP |
| east DOWN | bottom col 7 | row = col | LEFT |
| bottom LEFT | west row 7 | col = 7−row | UP |
| west DOWN | bottom col 0 | row = 7−col | RIGHT |
| east RIGHT | south col 0 | row same | RIGHT |
| south LEFT | east col 7 | row same | LEFT |
| west LEFT | south col 7 | row same | LEFT |
| south RIGHT | west col 0 | row same | RIGHT |
| top UP | south row 0 | col = 7−col | DOWN |
| south UP | top row 0 | col = 7−col | DOWN |
| bottom DOWN | south row 7 | col = 7−col | UP |
| south DOWN | bottom row 7 | col = 7−col | UP |

**Key points**
- Direction rotation is **not** identity: edges with Top/Bottom → East/West/South
  rotate the direction (RIGHT→DOWN, LEFT→DOWN, RIGHT→UP, LEFT→UP, UP↔DOWN).
- **Round-trip invariant**: applying a transition then its reverse returns the
  original square with the opposite direction:
  `T(F,s,d)=(G,s′,d′) ⇒ T(G,s′,opposite(d′))=(F,s,opposite(d))`.

## Diagonals & corners

Diagonal directions are `UP_LEFT/UP_RIGHT/DOWN_LEFT/DOWN_RIGHT` (48 directed
transitions, generated from the same orientations). A diagonal that would cross
a **3-face vertex (cube corner)** is blocked by default (`null`), controlled by
`cornerDiagonalsBlocked`. The 8 corners are the (1,1,1)-type vertices where three
faces meet.

## Rotation (snap-to-front)

CSS cube placement (H = half edge) and the container rotation that brings each
face flat-on to the viewer:

| face   | placement transform | snap (rotateX, rotateY) |
|--------|---------------------|-------------------------|
| north  | `translateZ(H)` | (0, 0) |
| south  | `rotateY(180deg) translateZ(H)` | (0, 180deg) |
| east   | `rotateY(90deg) translateZ(H)` | (0, −90deg) |
| west   | `rotateY(-90deg) translateZ(H)` | (0, 90deg) |
| top    | `rotateX(-90deg) translateZ(H)` | (90deg, 0) |
| bottom | `rotateX(90deg) translateZ(H)` | (−90deg, 0) |
