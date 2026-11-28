import { createBlankGameState, squareKey } from '../../engine';
import type { FaceId, GameState, Piece, PieceType, PlayerColor, Square } from '../../engine';

export interface TestStep {
  readonly from: Square;
  readonly to: Square;
}

export interface TestScenario {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly state: GameState;
  readonly snapFace?: FaceId;
  readonly steps: readonly TestStep[];
}

let counter = 0;

function makePiece(type: PieceType, owner: PlayerColor, face: FaceId): Piece {
  counter += 1;
  const piece: Piece = { id: `t${counter}`, type, owner, originKingdomId: face };
  if (type === 'king') piece.homeKingdomId = face;
  return piece;
}

interface Placement {
  readonly face: FaceId;
  readonly row: number;
  readonly col: number;
  readonly type: PieceType;
  readonly owner: PlayerColor;
}

function position(pieces: readonly Placement[]): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  for (const p of pieces) {
    board[squareKey({ face: p.face, row: p.row, col: p.col })] = makePiece(p.type, p.owner, p.face);
  }
  return { ...base, board, status: 'PLAYING' };
}

const sq = (face: FaceId, row: number, col: number): Square => ({ face, row, col });

/**
 * Scripted rule demonstrations. Each scenario is loaded onto the cube and its
 * steps are auto-played one every 1.5 s so a rule can be watched by eye.
 */
export const TEST_SCENARIOS: readonly TestScenario[] = [
  {
    id: 'rook-wrap',
    title: 'Rook slides around the belt',
    description:
      'A Rook is a straight line on the belt: from a kingdom edge it keeps sliding onto the neighbouring kingdom (North → East) without stopping at the seam.',
    state: position([{ face: 'north', row: 3, col: 0, type: 'rook', owner: 'white' }]),
    steps: [{ from: sq('north', 3, 0), to: sq('east', 3, 4) }],
  },
  {
    id: 'bishop-colour',
    title: 'Bishop keeps its colour across kingdoms',
    description:
      'A Bishop moving diagonally continues across the kingdom seam and stays on the same colour.',
    state: position([{ face: 'north', row: 4, col: 6, type: 'bishop', owner: 'white' }]),
    steps: [{ from: sq('north', 4, 6), to: sq('east', 1, 1) }],
  },
  {
    id: 'knight-seam',
    title: 'Knight jumps the seam',
    description: 'The Knight L-jump wraps around the belt edge and lands on the neighbouring kingdom.',
    state: position([{ face: 'north', row: 4, col: 7, type: 'knight', owner: 'white' }]),
    steps: [{ from: sq('north', 4, 7), to: sq('east', 6, 0) }],
  },
  {
    id: 'en-passant',
    title: 'En passant',
    description:
      'A Pawn double-step is answered by an adjacent enemy Pawn capturing diagonally onto the passed square.',
    state: position([
      { face: 'north', row: 6, col: 3, type: 'pawn', owner: 'white' },
      { face: 'north', row: 4, col: 4, type: 'pawn', owner: 'black' },
    ]),
    snapFace: 'north',
    steps: [
      { from: sq('north', 6, 3), to: sq('north', 4, 3) },
      { from: sq('north', 4, 4), to: sq('north', 5, 3) },
    ],
  },
  {
    id: 'castling',
    title: 'Castling',
    description:
      'With the path clear and neither piece moved, the King castles: the King moves two squares and the Rook jumps to its other side.',
    state: position([
      { face: 'north', row: 7, col: 4, type: 'king', owner: 'white' },
      { face: 'north', row: 7, col: 7, type: 'rook', owner: 'white' },
    ]),
    snapFace: 'north',
    steps: [{ from: sq('north', 7, 4), to: sq('north', 7, 6) }],
  },
  {
    id: 'promotion',
    title: 'Promotion',
    description: 'A Pawn reaching the far rank is promoted — this engine promotes it to a Queen.',
    state: position([{ face: 'north', row: 1, col: 0, type: 'pawn', owner: 'white' }]),
    snapFace: 'north',
    steps: [{ from: sq('north', 1, 0), to: sq('north', 0, 0) }],
  },
  {
    id: 'top-move',
    title: 'Top kingdom is playable',
    description:
      'Pieces already standing on the Top kingdom move like a normal 8×8 board (the old build froze them).',
    state: position([{ face: 'top', row: 3, col: 3, type: 'rook', owner: 'white' }]),
    snapFace: 'top',
    steps: [{ from: sq('top', 3, 3), to: sq('top', 3, 6) }],
  },
];
