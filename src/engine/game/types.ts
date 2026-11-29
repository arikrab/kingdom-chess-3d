import type { FaceId, Square } from '../types';

export type PlayerColor = 'white' | 'black';
export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type KingdomState = 'CONTESTED' | 'WON';
export type TieBreakerMode = 'DRAW' | 'SUDDEN_DEATH_FIRST_KING' | 'SUDDEN_DEATH_ALL_KINGS';
export type GameStatus = 'SETUP' | 'PLAYING' | 'WON' | 'DRAW';

/** Board key: `${face}:${row}:${col}`. */
export type SquareKey = string;

export interface Piece {
  id: string;
  type: PieceType;
  owner: PlayerColor;
  /** The kingdom the piece belongs to (used for the post-win cooldown). */
  originKingdomId: FaceId;
  /** Kings only: the kingdom whose point this King is defending. */
  homeKingdomId?: FaceId;
  /** True once this King's kingdom has been won (roams as a battle piece). */
  isBattleKing?: boolean;
  /** True once the piece has moved (disables castling for Kings/Rooks). */
  hasMoved?: boolean;
}

export interface Kingdom {
  faceId: FaceId;
  state: KingdomState;
  winner: PlayerColor | null;
  /** Number of moves made inside this kingdom (drives the Lock Rule). */
  movesMade: number;
}

export interface Move {
  pieceId: string;
  /** Type of the piece that moved (lets the log be rebuilt after an undo). */
  pieceType?: PieceType;
  from: Square;
  to: Square;
  capturedPieceId?: string;
  promotion?: PieceType;
  /** Whether this move crossed a face edge. */
  crossesFace: boolean;
  /** Set for a castling move (the Rook move is implied). */
  castling?: 'kingside' | 'queenside';
  /** Set when this move captures a pawn en passant. */
  enPassant?: boolean;
}

export interface CooldownEntry {
  pieceId: string;
  /** Remaining full turn cycles (2 plies each) the piece cannot move. */
  remainingCycles: number;
}

export interface CapturedKingRecord {
  kingPieceId: string;
  kingOwner: PlayerColor;
  homeKingdomId: FaceId;
  capturedBy: PlayerColor;
  atTurnCycle: number;
}

/**
 * Full match state. Plain JSON-serializable (no Map/Set/Date/functions) so it
 * can be saved/loaded and moved over the network unchanged.
 */
export interface GameState {
  version: number;
  activePlayer: PlayerColor;
  turnCycleIndex: number;
  board: Record<SquareKey, Piece>;
  kingdoms: Record<FaceId, Kingdom>;
  tieBreakerMode: TieBreakerMode;
  capturedKings: CapturedKingRecord[];
  cooldowns: CooldownEntry[];
  moveHistory: Move[];
  /** Square a pawn may capture onto en passant on the next move. */
  enPassantTarget?: Square;
  /** True once a 3-3 tie switched into sudden death (game still playing). */
  tieBreakActive?: boolean;
  winner: PlayerColor | null;
  isDraw: boolean;
  status: GameStatus;
}
