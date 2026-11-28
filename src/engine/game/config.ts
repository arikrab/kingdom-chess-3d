import type { FaceId } from '../types';
import type { TieBreakerMode } from './types';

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
};

/** Whether pieces on `face` may move across its edges into another kingdom. */
export function canCrossFaces(face: FaceId, config: GameConfig = DEFAULT_CONFIG): boolean {
  return config.interKingdomFaces.includes(face);
}
