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

interface ArmyPlacement {
  readonly face: FaceId;
  readonly owner: PlayerColor;
  /** Row holding the back rank (R N B Q K B N R). */
  readonly backRow: number;
  /** Row holding the eight pawns. */
  readonly pawnRow: number;
}

/**
 * Starting position for the N/S/E/W belt: a full army on every belt kingdom,
 * alternating around the ring north → east → south → west.
 *
 *   North  White   South  White
 *   East   Black   West   Black
 *
 * Each King's home kingdom is the face it starts on.
 */
const ARMIES: readonly ArmyPlacement[] = [
  { face: 'north', owner: 'white', backRow: 7, pawnRow: 6 },
  { face: 'south', owner: 'white', backRow: 7, pawnRow: 6 },
  { face: 'east', owner: 'black', backRow: 0, pawnRow: 1 },
  { face: 'west', owner: 'black', backRow: 0, pawnRow: 1 },
];

export function createDemoGame(): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  const place = (face: FaceId, row: number, col: number, piece: Piece): void => {
    board[squareKey({ face, row, col })] = piece;
  };

  for (const army of ARMIES) {
    for (let col = 0; col < 8; col += 1) {
      const type = BACK_RANK[col];
      if (type !== undefined) {
        place(army.face, army.backRow, col, makePiece(type, army.owner, army.face));
      }
      place(army.face, army.pawnRow, col, makePiece('pawn', army.owner, army.face));
    }
  }

  return { ...base, board, status: 'PLAYING' };
}
