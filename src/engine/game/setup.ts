import type { FaceId } from '../types';
import { squareKey } from './board';
import { createBlankGameState } from './state';
import type { GameState, Piece, PieceType, PlayerColor } from './types';

const BACK_RANK: readonly PieceType[] = [
  'rook',
  'knight',
  'bishop',
  'queen',
  'king',
  'bishop',
  'knight',
  'rook',
];

const ALL_FACES: readonly FaceId[] = [
  'north',
  'south',
  'east',
  'west',
  'top',
  'bottom',
];

/**
 * Standard starting position for the cube: every kingdom holds a full chess
 * set — White on the top two ranks, Black on the bottom two — so each face is a
 * standard chess starting position with both colours. White's back rank sits on
 * row 7 (rank 1) and Black's on row 0 (rank 8); that also makes Bottom White's
 * entry side and Top Black's entry side.
 *
 * Pure and deterministic: a fresh id counter per call means two calls return
 * deep-equal states with identical piece ids, unlike a module-level counter.
 */
export function createStandardSetup(): GameState {
  let counter = 0;

  const makePiece = (type: PieceType, owner: PlayerColor, origin: FaceId): Piece => {
    counter += 1;
    const piece: Piece = {
      id: `${owner[0] ?? 'x'}${type[0] ?? 'x'}${counter}`,
      type,
      owner,
      originKingdomId: origin,
    };
    if (type === 'king') piece.homeKingdomId = origin;
    return piece;
  };

  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  const place = (face: FaceId, row: number, col: number, piece: Piece): void => {
    board[squareKey({ face, row, col })] = piece;
  };

  for (const face of ALL_FACES) {
    for (let col = 0; col < 8; col += 1) {
      const type = BACK_RANK[col];
      if (type !== undefined) {
        place(face, 7, col, makePiece(type, 'white', face));
        place(face, 0, col, makePiece(type, 'black', face));
      }
      place(face, 6, col, makePiece('pawn', 'white', face));
      place(face, 1, col, makePiece('pawn', 'black', face));
    }
  }

  return { ...base, board, status: 'PLAYING' };
}
