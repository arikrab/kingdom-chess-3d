import type { FaceId } from '../types';
import type { TieBreakerMode } from './types';

/**
 * Moves made in a Top/Bottom kingdom that open its edge rows: once a kingdom
 * has this many moves, its edge ranks may be entered/exited by either side.
 * Kept as an exported constant because the UI unlock badge displays it.
 */
export const KNIGHT_EDGE_UNLOCK_BOARD_MOVES = 14;

/**
 * Total plies after which the Top/Bottom edge rows open on both faces,
 * regardless of how many moves each kingdom has seen. Kept as an exported
 * constant because the UI unlock badge displays it.
 */
export const KNIGHT_EDGE_UNLOCK_TOTAL_PLIES = 80;

/**
 * Rule configuration. Every gameplay rule that has been flagged as "keep
 * configurable" lives here. The engine reads this; nothing is hard-coded.
 */
export interface GameConfig {
  /** Lock Rule: pieces cannot leave/enter a kingdom until it has a move. */
  readonly lockRuleEnabled: boolean;
  /** Diagonal movement across the 8 cube corners is blocked. */
  readonly cornerDiagonalsBlocked: boolean;
  /** A pawn crossing faces keeps its entry direction (straight). */
  readonly pawnContinuesStraight: boolean;
  /** Post-win cooldown length in full turn cycles. */
  readonly cooldownCycles: number;
  /** Whether the post-win cooldown is applied at all. */
  readonly cooldownAppliesToPieces: boolean;
  /** Chosen before the match (applies only at a 3-3 tie). */
  readonly tieBreakerMode: TieBreakerMode;
  /** Kingdoms whose pieces may cross onto adjacent kingdoms (the "belt"). */
  readonly interKingdomFaces: readonly FaceId[];
  /** Self-contained kingdoms: no cross-face movement (separate mini-game). */
  readonly isolatedFaces: readonly FaceId[];
  /**
   * Top/Bottom edge-row unlock: number of moves made in that kingdom after which
   * its edge rows (Black rows 0-1, White rows 6-7) open to either colour.
   */
  readonly knightEdgeUnlockBoardMoves: number;
  /** Total plies after which both Top and Bottom edge rows open (whichever first). */
  readonly knightEdgeUnlockTotalPlies: number;
  /**
   * When true, entry into and exit out of Top/Bottom must land on the mover's
   * own starting rows (Black rows 0-1, White rows 6-7) until the edge unlock;
   * when false, any row is allowed immediately.
   */
  readonly sameSideEntryUntilUnlock: boolean;
  /**
   * When true, pieces on Top/Bottom may not capture backwards onto the belt
   * until both colours have at least one piece on Top/Bottom; when false the
   * backward capture is allowed immediately.
   */
  readonly backwardCaptureLock: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  lockRuleEnabled: true,
  cornerDiagonalsBlocked: true,
  pawnContinuesStraight: true,
  cooldownCycles: 5,
  cooldownAppliesToPieces: true,
  tieBreakerMode: 'DRAW',
  // Adjusted from the observed topology: only the four side kingdoms connect;
  // Top/Bottom play separately until their rules are defined.
  interKingdomFaces: ['north', 'south', 'east', 'west'],
  isolatedFaces: ['top', 'bottom'],
  knightEdgeUnlockBoardMoves: KNIGHT_EDGE_UNLOCK_BOARD_MOVES,
  knightEdgeUnlockTotalPlies: KNIGHT_EDGE_UNLOCK_TOTAL_PLIES,
  sameSideEntryUntilUnlock: true,
  backwardCaptureLock: true,
};

/** Whether pieces on `face` may move across its edges into another kingdom. */
export function canCrossFaces(face: FaceId, config: GameConfig = DEFAULT_CONFIG): boolean {
  return config.interKingdomFaces.includes(face);
}
