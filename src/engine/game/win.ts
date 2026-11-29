import { isFaceId } from '../types';
import type { FaceId } from '../types';
import { addCooldown } from './cooldown';
import { DEFAULT_CONFIG } from './config';
import type { GameConfig } from './config';
import { hasLegalMoves } from './movegen';
import { resolveTieBreaker } from './tie-breaker';
import { otherPlayer } from './turn';
import type { CapturedKingRecord, GameState, Kingdom, Piece, PlayerColor } from './types';

/** The cube face a piece stands on, read from its board key. */
function standingFace(boardKey: string): FaceId | null {
  const idx = boardKey.indexOf(':');
  if (idx <= 0) return null;
  const face = boardKey.slice(0, idx);
  return isFaceId(face) ? face : null;
}

/** Number of kingdoms already won by `winner`. */
function kingdomsWonBy(state: GameState, winner: PlayerColor): number {
  let count = 0;
  for (const kingdom of Object.values(state.kingdoms)) {
    if (kingdom.winner === winner) count += 1;
  }
  return count;
}

/** Number of King pieces `owner` still has on the board. */
function kingsOnBoard(state: GameState, owner: PlayerColor): number {
  let count = 0;
  for (const piece of Object.values(state.board)) {
    if (piece.type === 'king' && piece.owner === owner) count += 1;
  }
  return count;
}

/**
 * Post-win cooldown: every remaining piece of the freshly won kingdom is
 * frozen for `cycles` full turn cycles — except Pawns and Kings currently
 * standing outside their home kingdom (guest exception).
 */
function applyPostWinCooldown(state: GameState, home: FaceId, cycles: number): GameState {
  const cooled: string[] = [];
  for (const [key, piece] of Object.entries(state.board)) {
    if (piece.originKingdomId !== home) continue;
    const face = standingFace(key);
    if (face === null) continue;
    if ((piece.type === 'pawn' || piece.type === 'king') && face !== home) continue;
    cooled.push(piece.id);
  }
  return addCooldown(state, cooled, cycles);
}

/**
 * Resolve the outcome of a just-applied move:
 * - a King capture wins its home kingdom's point and freezes that kingdom's
 *   remaining pieces (guest Pawns/Kings excepted);
 * - 4 of 6 kingdoms wins the match;
 * - 3-3 triggers the configured tie-breaker (DRAW / sudden death);
 * - the side to move with no legal move is stalemated (draw).
 *
 * Must be called BEFORE advanceTurn: `state.activePlayer` is the mover and
 * `state.turnCycleIndex` the pre-advance cycle (used for the capture record).
 */
export function resolveAfterMove(
  state: GameState,
  config: GameConfig = DEFAULT_CONFIG,
  captured: Piece | null,
): GameState {
  if (state.status === 'WON' || state.status === 'DRAW') return state;

  let next = state;
  const mover = next.activePlayer;
  const tieBreakWasActive = state.tieBreakActive === true;

  if (captured !== null && captured.type === 'king' && captured.homeKingdomId !== undefined) {
    const record: CapturedKingRecord = {
      kingPieceId: captured.id,
      kingOwner: captured.owner,
      homeKingdomId: captured.homeKingdomId,
      capturedBy: mover,
      atTurnCycle: next.turnCycleIndex,
    };
    next = { ...next, capturedKings: [...next.capturedKings, record] };

    const home = captured.homeKingdomId;
    const kingdom: Kingdom | undefined = next.kingdoms[home];
    if (kingdom !== undefined && kingdom.state === 'CONTESTED') {
      const kingdoms = { ...next.kingdoms };
      kingdoms[home] = { ...kingdom, state: 'WON', winner: mover };
      next = { ...next, kingdoms };
      if (config.cooldownAppliesToPieces) {
        next = applyPostWinCooldown(next, home, config.cooldownCycles);
      }
    }
    // Already 'WON': the King was a battle piece — no point, no cooldown.
  }

  // Sudden death, first King: the very next King capture after 3-3 wins.
  if (
    tieBreakWasActive &&
    config.tieBreakerMode === 'SUDDEN_DEATH_FIRST_KING' &&
    captured !== null &&
    captured.type === 'king'
  ) {
    return { ...next, status: 'WON', winner: mover };
  }

  const whiteScore = kingdomsWonBy(next, 'white');
  const blackScore = kingdomsWonBy(next, 'black');

  if (whiteScore >= 4) {
    next = { ...next, status: 'WON', winner: 'white' };
  } else if (blackScore >= 4) {
    next = { ...next, status: 'WON', winner: 'black' };
  } else if (whiteScore === 3 && blackScore === 3) {
    const result = resolveTieBreaker({
      mode: config.tieBreakerMode,
      whiteScore,
      blackScore,
      whiteKings: kingsOnBoard(next, 'white'),
      blackKings: kingsOnBoard(next, 'black'),
    });
    if (result === 'DRAW') {
      next = { ...next, status: 'DRAW', isDraw: true };
    } else if (result === 'WHITE_WINS') {
      next = { ...next, status: 'WON', winner: 'white' };
    } else if (result === 'BLACK_WINS') {
      next = { ...next, status: 'WON', winner: 'black' };
    } else {
      next = { ...next, tieBreakActive: true };
    }
  }

  // Stalemate: the side to move next has no legal move — unless the move
  // already ended the game.
  if (next.status !== 'WON' && next.status !== 'DRAW') {
    const toMove: GameState = { ...next, activePlayer: otherPlayer(next.activePlayer) };
    if (!hasLegalMoves(toMove, config)) {
      next = { ...next, status: 'DRAW', isDraw: true };
    }
  }

  return next;
}
