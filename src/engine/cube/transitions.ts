import type { Direction, Edge, EdgeTransition, FaceId, StepResult } from '../types';

export const DIRECTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const;

const t = (
  fromFace: FaceId,
  fromDirection: Direction,
  toFace: FaceId,
  toEdge: Edge,
  reversed: boolean,
  rotatedDirection: Direction,
): EdgeTransition => ({
  fromFace,
  fromDirection,
  toFace,
  toEdge,
  reversed,
  rotatedDirection,
});

/**
 * The 24 directed cardinal edge transitions. Each row is `(face, direction)`
 * that exits a face → `(toFace, toEdge, reversed, rotatedDirection)`.
 * Derived from FACE_ORIENTATIONS via straight-line continuity across 90° edges;
 * locked in by tests against this exact table.
 */
const TABLE: EdgeTransition[] = [
  // north
  t('north', 'UP', 'top', 'bottom', false, 'UP'),
  t('north', 'DOWN', 'bottom', 'top', false, 'DOWN'),
  t('north', 'RIGHT', 'east', 'left', false, 'RIGHT'),
  t('north', 'LEFT', 'west', 'right', false, 'LEFT'),
  // south
  t('south', 'UP', 'top', 'top', true, 'DOWN'),
  t('south', 'DOWN', 'bottom', 'bottom', true, 'UP'),
  t('south', 'RIGHT', 'west', 'left', false, 'RIGHT'),
  t('south', 'LEFT', 'east', 'right', false, 'LEFT'),
  // east
  t('east', 'UP', 'top', 'right', true, 'LEFT'),
  t('east', 'DOWN', 'bottom', 'right', false, 'LEFT'),
  t('east', 'RIGHT', 'south', 'left', false, 'RIGHT'),
  t('east', 'LEFT', 'north', 'right', false, 'LEFT'),
  // west
  t('west', 'UP', 'top', 'left', false, 'RIGHT'),
  t('west', 'DOWN', 'bottom', 'left', true, 'RIGHT'),
  t('west', 'RIGHT', 'north', 'left', false, 'RIGHT'),
  t('west', 'LEFT', 'south', 'right', false, 'LEFT'),
  // top
  t('top', 'UP', 'south', 'top', true, 'DOWN'),
  t('top', 'DOWN', 'north', 'top', false, 'DOWN'),
  t('top', 'RIGHT', 'east', 'top', true, 'DOWN'),
  t('top', 'LEFT', 'west', 'top', false, 'DOWN'),
  // bottom
  t('bottom', 'UP', 'north', 'bottom', false, 'UP'),
  t('bottom', 'DOWN', 'south', 'bottom', true, 'UP'),
  t('bottom', 'RIGHT', 'east', 'bottom', false, 'UP'),
  t('bottom', 'LEFT', 'west', 'bottom', true, 'UP'),
];

/** Keyed by `${face}:${direction}`. */
export const CARDINAL_TRANSITIONS: Record<string, EdgeTransition> = Object.fromEntries(
  TABLE.map((e) => [`${e.fromFace}:${e.fromDirection}`, e]),
);

export function oppositeDirection(dir: Direction): Direction {
  switch (dir) {
    case 'UP':
      return 'DOWN';
    case 'DOWN':
      return 'UP';
    case 'LEFT':
      return 'RIGHT';
    case 'RIGHT':
      return 'LEFT';
    default:
      throw new Error(`Unknown direction: ${dir}`);
  }
}

export function oppositeFace(face: FaceId): FaceId {
  switch (face) {
    case 'north':
      return 'south';
    case 'south':
      return 'north';
    case 'east':
      return 'west';
    case 'west':
      return 'east';
    case 'top':
      return 'bottom';
    case 'bottom':
      return 'top';
    default:
      throw new Error(`Unknown face: ${face}`);
  }
}

/**
 * One cardinal step from a square. Wraps across an edge when the step leaves the
 * face. Always returns a valid square (every cardinal edge leads to a neighbor).
 */
export function stepCardinal(face: FaceId, row: number, col: number, dir: Direction): StepResult {
  let r = row;
  let c = col;
  switch (dir) {
    case 'UP':
      r -= 1;
      break;
    case 'DOWN':
      r += 1;
      break;
    case 'LEFT':
      c -= 1;
      break;
    case 'RIGHT':
      c += 1;
      break;
    default:
      throw new Error(`Unknown direction: ${dir}`);
  }

  if (r >= 0 && r < 8 && c >= 0 && c < 8) {
    return { square: { face, row: r, col: c }, direction: dir };
  }

  const transition = CARDINAL_TRANSITIONS[`${face}:${dir}`];
  if (!transition) {
    throw new Error(`No transition for ${face}:${dir}`);
  }

  // Tangent coordinate along the crossed edge (column for top/bottom edges,
  // row for left/right edges); maps through the edge, flipping if reversed.
  const tangent = dir === 'UP' || dir === 'DOWN' ? col : row;
  const entryTangent = transition.reversed ? 7 - tangent : tangent;

  let entryRow: number;
  let entryCol: number;
  switch (transition.toEdge) {
    case 'top':
      entryRow = 0;
      entryCol = entryTangent;
      break;
    case 'bottom':
      entryRow = 7;
      entryCol = entryTangent;
      break;
    case 'left':
      entryRow = entryTangent;
      entryCol = 0;
      break;
    case 'right':
      entryRow = entryTangent;
      entryCol = 7;
      break;
    default:
      throw new Error(`Unknown edge: ${transition.toEdge}`);
  }

  return {
    square: { face: transition.toFace, row: entryRow, col: entryCol },
    direction: transition.rotatedDirection,
  };
}

/** The four faces sharing an edge with `face` (deduplicated). */
export function getAdjacentFaces(face: FaceId): FaceId[] {
  const neighbors: FaceId[] = [];
  for (const dir of DIRECTIONS) {
    const transition = CARDINAL_TRANSITIONS[`${face}:${dir}`];
    if (transition && !neighbors.includes(transition.toFace)) {
      neighbors.push(transition.toFace);
    }
  }
  return neighbors;
}
