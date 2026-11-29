import { describe, expect, it } from 'vitest';
import { describeMove, squareLabel } from './notation';
import type { Move } from './types';

function move(from: [string, number, number], to: [string, number, number], extra: Partial<Move> = {}): Move {
  return {
    pieceId: 'p1',
    from: { face: from[0] as never, row: from[1], col: from[2] },
    to: { face: to[0] as never, row: to[1], col: to[2] },
    crossesFace: from[0] !== to[0],
    ...extra,
  };
}

describe('squareLabel', () => {
  it('labels cube squares with the face letter + file + rank', () => {
    expect(squareLabel('north', 6, 0)).toBe('Na2');
    expect(squareLabel('east', 0, 7)).toBe('Eh8');
    expect(squareLabel('top', 7, 3)).toBe('Td1');
  });
});

describe('describeMove', () => {
  it('writes a quiet pawn move', () => {
    expect(describeMove(move(['north', 6, 0], ['north', 5, 0]))).toBe('Na2→Na3');
  });

  it('writes a knight move', () => {
    expect(describeMove(move(['north', 0, 1], ['north', 2, 0]))).toBe('Nb8→Na6');
  });

  it('writes a capture (including cross-face)', () => {
    const m = move(['north', 7, 0], ['east', 7, 7], { capturedPieceId: 'x' });
    expect(describeMove(m)).toBe('Na1×Eh1');
  });

  it('writes a promotion', () => {
    const m = move(['north', 1, 0], ['north', 0, 0], { promotion: 'queen' });
    expect(describeMove(m)).toBe('Na7→Na8=Q');
  });

  it('writes an en-passant capture', () => {
    const m = move(['north', 4, 3], ['north', 5, 2], { enPassant: true });
    expect(describeMove(m)).toBe('Nd4×Nc3 e.p.');
  });

  it('writes castling', () => {
    expect(describeMove(move(['north', 7, 4], ['north', 7, 6], { castling: 'kingside' }))).toBe(
      '0-0',
    );
    expect(
      describeMove(move(['north', 7, 4], ['north', 7, 2], { castling: 'queenside' })),
    ).toBe('0-0-0');
  });
});
