export type {
  CapturedKingRecord,
  CooldownEntry,
  GameState,
  GameStatus,
  Kingdom,
  KingdomState,
  Move,
  Piece,
  PieceType,
  PlayerColor,
  SquareKey,
  TieBreakerMode,
} from './types';
export type { GameConfig } from './config';
export { DEFAULT_CONFIG, canCrossFaces } from './config';
export { getPiece, parseSquareKey, squareKey, withPiece, withoutSquare } from './board';
export { advanceTurn, otherPlayer } from './turn';
export { GAME_STATE_VERSION, deserializeGameState, serializeGameState } from './serialize';
export { createBlankGameState, createBlankKingdoms } from './state';
export { createStandardSetup } from './setup';
export {
  canCrossBoundary,
  canEnterTopBottom,
  KNIGHT_EDGE_UNLOCK_BOARD_MOVES,
  KNIGHT_EDGE_UNLOCK_TOTAL_PLIES,
  kingdomUnlocked,
  pliesPlayed,
  stepSquare,
} from './movement';
export { applyMove } from './apply-move';
export type { MoveOutcome } from './apply-move';
export { addCooldown, advanceCooldowns, cooldownFor, isOnCooldown } from './cooldown';
export { resolveTieBreaker } from './tie-breaker';
export type { TieBreakerInput, TieBreakerResult } from './tie-breaker';
export { BELT_FACES, BELT_ROWS, BELT_WIDTH, fromBelt, isBeltFace, toBelt, wrapCol } from './belt';
export type { BeltFace, BeltSquare } from './belt';
export { generateMoves, hasLegalMoves, isSquareAttacked, knightCubeJumps } from './movegen';
export type { MoveGenOptions } from './movegen';
export { resolveAfterMove } from './win';
export { describeMove, squareLabel } from './notation';
export { isLegalMove, PROMOTION_CHOICES, validateMove } from './validate';
export type { MoveValidation } from './validate';
export { agreeDraw, resign } from './result';
