import {
  createBlankGameState,
} from '../../engine';
import type { FaceId, GameState, Piece, PieceType, PlayerColor } from '../../engine';

let counter = 0;

function makePiece(type: PieceType, owner: PlayerColor, origin: FaceId): Piece {
  counter += 1;
  return { id: `${owner[0] ?? 'x'}${type[0] ?? 'x'}${counter}`, type, owner, originKingdomId: origin };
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

/**
 * Demo position for the N/S/E/W belt: White's army on North, Black's on East.
 * This is a placeholder so the interactive layer can be exercised; replace with
 * the real starting layout once the rule set is finalised.
 */
export function createDemoGame(): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  const place = (face: FaceId, row: number, col: number, piece: Piece): void => {
    board[`${face}:${row}:${col}`] = piece;
  };

  for (let col = 0; col < 8; col += 1) {
    const type = BACK_RANK[col];
    if (type === undefined) continue;
    place('north', 7, col, makePiece(type, 'white', 'north'));
    place('north', 6, col, makePiece('pawn', 'white', 'north'));
    place('east', 0, col, makePiece(type, 'black', 'east'));
    place('east', 1, col, makePiece('pawn', 'black', 'east'));
  }

  return { ...base, board, status: 'PLAYING' };
}
