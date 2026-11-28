import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import type { Direction, Edge, FaceId } from '../types';
import {
  CARDINAL_TRANSITIONS,
  DIRECTIONS,
  getAdjacentFaces,
  oppositeDirection,
  oppositeFace,
  stepCardinal,
} from './transitions';

type Expected = [FaceId, Direction, FaceId, Edge, boolean, Direction];

const EXPECTED: Expected[] = [
  ['north', 'UP', 'top', 'bottom', false, 'UP'],
  ['north', 'DOWN', 'bottom', 'top', false, 'DOWN'],
  ['north', 'RIGHT', 'east', 'left', false, 'RIGHT'],
  ['north', 'LEFT', 'west', 'right', false, 'LEFT'],
  ['south', 'UP', 'top', 'top', true, 'DOWN'],
  ['south', 'DOWN', 'bottom', 'bottom', true, 'UP'],
  ['south', 'RIGHT', 'west', 'left', false, 'RIGHT'],
  ['south', 'LEFT', 'east', 'right', false, 'LEFT'],
  ['east', 'UP', 'top', 'right', true, 'LEFT'],
  ['east', 'DOWN', 'bottom', 'right', false, 'LEFT'],
  ['east', 'RIGHT', 'south', 'left', false, 'RIGHT'],
  ['east', 'LEFT', 'north', 'right', false, 'LEFT'],
  ['west', 'UP', 'top', 'left', false, 'RIGHT'],
  ['west', 'DOWN', 'bottom', 'left', true, 'RIGHT'],
  ['west', 'RIGHT', 'north', 'left', false, 'RIGHT'],
  ['west', 'LEFT', 'south', 'right', false, 'LEFT'],
  ['top', 'UP', 'south', 'top', true, 'DOWN'],
  ['top', 'DOWN', 'north', 'top', false, 'DOWN'],
  ['top', 'RIGHT', 'east', 'top', true, 'DOWN'],
  ['top', 'LEFT', 'west', 'top', false, 'DOWN'],
  ['bottom', 'UP', 'north', 'bottom', false, 'UP'],
  ['bottom', 'DOWN', 'south', 'bottom', true, 'UP'],
  ['bottom', 'RIGHT', 'east', 'bottom', false, 'UP'],
  ['bottom', 'LEFT', 'west', 'bottom', true, 'UP'],
];

describe('CARDINAL_TRANSITIONS', () => {
  it('has exactly 24 directed entries', () => {
    expect(Object.keys(CARDINAL_TRANSITIONS)).toHaveLength(24);
  });

  it('matches the reference table', () => {
    for (const [from, dir, toFace, toEdge, reversed, rotated] of EXPECTED) {
      const entry = CARDINAL_TRANSITIONS[`${from}:${dir}`];
      expect(entry, `${from}:${dir} should exist`).toBeDefined();
      expect(entry!.toFace).toBe(toFace);
      expect(entry!.toEdge).toBe(toEdge);
      expect(entry!.reversed).toBe(reversed);
      expect(entry!.rotatedDirection).toBe(rotated);
    }
  });

  it('each face has 4 distinct outgoing neighbors', () => {
    for (const face of FACE_IDS) {
      const neighbors = new Set<FaceId>();
      for (const dir of DIRECTIONS) {
        neighbors.add(CARDINAL_TRANSITIONS[`${face}:${dir}`]!.toFace);
      }
      expect(neighbors.size).toBe(4);
    }
  });

  it('no face is adjacent to itself or its opposite', () => {
    for (const face of FACE_IDS) {
      const neighbors = getAdjacentFaces(face);
      expect(neighbors).not.toContain(face);
      expect(neighbors).not.toContain(oppositeFace(face));
    }
  });
});

describe('stepCardinal', () => {
  it('moves interior cells without changing face or direction', () => {
    const s = stepCardinal('north', 3, 4, 'UP');
    expect(s.square).toEqual({ face: 'north', row: 2, col: 4 });
    expect(s.direction).toBe('UP');
  });

  it('round-trips every cell and every direction', () => {
    for (const face of FACE_IDS) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          for (const dir of DIRECTIONS) {
            const step = stepCardinal(face, r, c, dir);
            const back = stepCardinal(
              step.square.face,
              step.square.row,
              step.square.col,
              oppositeDirection(step.direction),
            );
            expect(back.square).toEqual({ face, row: r, col: c });
            expect(back.direction).toBe(oppositeDirection(dir));
          }
        }
      }
    }
  });
});
