import { createBlankGameState, squareKey } from '../../engine';
import type { FaceId, GameState, Piece, PieceType, PlayerColor } from '../../engine';

let counter = 0;

function makePiece(type: PieceType, owner: PlayerColor, origin: FaceId): Piece {
  counter += 1;
  const piece: Piece = {
    id: `${owner[0] ?? 'x'}${type[0] ?? 'x'}${counter}`,
    type,
    owner,
    originKingdomId: origin,
  };
  if (type === 'king') piece.homeKingdomId = origin;
  return piece;
}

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
 * Starting position for the cube: every kingdom holds a full chess set — White
 * on the top two ranks, Black on the bottom two — so each face is a standard
 * chess starting position with both colours.
 */
export function createDemoGame(): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  const place = (face: FaceId, row: number, col: number, piece: Piece): void => {
    board[squareKey({ face, row, col })] = piece;
  };

  for (const face of ALL_FACES) {
    for (let col = 0; col < 8; col += 1) {
      const type = BACK_RANK[col];
      if (type !== undefined) {
        // White advances up, so White's back rank sits on the bottom edge (rank
        // 1) and Black's on the top edge (rank 8). That also makes the Bottom
        // face White's entry side and the Top face Black's entry side.
        place(face, 7, col, makePiece(type, 'white', face));
        place(face, 0, col, makePiece(type, 'black', face));
      }
      place(face, 6, col, makePiece('pawn', 'white', face));
      place(face, 1, col, makePiece('pawn', 'black', face));
    }
  }

  return { ...base, board, status: 'PLAYING' };
}
