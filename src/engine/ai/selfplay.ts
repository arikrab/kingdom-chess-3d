import { FACE_IDS, isFaceId } from '../types';
import type { FaceId, Square } from '../types';
import { applyMove } from '../game/apply-move';
import { squareKey } from '../game/board';
import { DEFAULT_CONFIG } from '../game/config';
import type { GameConfig } from '../game/config';
import { isOnCooldown } from '../game/cooldown';
import { generateMoves } from '../game/movegen';
import { pliesPlayed } from '../game/movement';
import { createStandardSetup } from '../game/setup';
import type { GameState, GameStatus, Move, PlayerColor } from '../game/types';
import { chooseBotMove } from './bot';
import type { BotDifficulty } from './bot';

/** Plies played when `maxPlies` is not supplied. */
export const DEFAULT_SELFPLAY_MAX_PLIES = 200;

export type SelfPlayStopReason = 'max-plies' | 'no-moves' | 'game-over';

export interface SelfPlayOptions {
  readonly difficulty: BotDifficulty;
  readonly seed: number;
  readonly maxPlies?: number;
  /** Starting position; defaults to the standard 192-piece layout. */
  readonly setup?: GameState;
  readonly config?: GameConfig;
}

export interface SelfPlayReport {
  readonly difficulty: BotDifficulty;
  readonly seed: number;
  readonly plies: number;
  readonly captures: number;
  readonly status: GameStatus;
  readonly winner: PlayerColor | null;
  readonly kingdomsWon: { readonly white: number; readonly black: number };
  /** Rule-conformance violations; must be empty. */
  readonly violations: readonly string[];
  readonly stopReason: SelfPlayStopReason;
}

/** A deterministic `() => number` PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sameSquare(a: Square, b: Square): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

function sameMove(a: Move, b: Move): boolean {
  return (
    a.pieceId === b.pieceId &&
    sameSquare(a.from, b.from) &&
    sameSquare(a.to, b.to) &&
    a.promotion === b.promotion &&
    a.castling === b.castling &&
    a.enPassant === b.enPassant
  );
}

function describeSquare(square: Square): string {
  return `${square.face}:${square.row}:${square.col}`;
}

function describeMove(move: Move): string {
  return `${move.pieceId} ${describeSquare(move.from)}->${describeSquare(move.to)}`;
}

function countPieces(state: GameState): number {
  return Object.keys(state.board).length;
}

function kingdomsWonBy(state: GameState, player: PlayerColor): number {
  let count = 0;
  for (const face of FACE_IDS) {
    if (state.kingdoms[face].winner === player) count += 1;
  }
  return count;
}

/** True once both colours have at least one piece on the Top/Bottom faces. */
function bothColorsOnTopBottom(state: GameState): boolean {
  let white = false;
  let black = false;
  for (const key of Object.keys(state.board)) {
    const face = key.slice(0, key.indexOf(':'));
    if (face !== 'top' && face !== 'bottom') continue;
    const piece = state.board[key];
    if (!piece) continue;
    if (piece.owner === 'white') white = true;
    else black = true;
    if (white && black) return true;
  }
  return false;
}

/** Board keys must be `${knownFace}:${row 0-7}:${col 0-7}` and piece ids unique. */
function checkBoardInvariants(state: GameState, plies: number, violations: string[]): void {
  const ids: string[] = [];
  for (const [key, piece] of Object.entries(state.board)) {
    const parts = key.split(':');
    const faceRaw = parts[0];
    const rowRaw = parts[1];
    const colRaw = parts[2];
    if (
      parts.length !== 3 ||
      faceRaw === undefined ||
      rowRaw === undefined ||
      colRaw === undefined ||
      !isFaceId(faceRaw) ||
      !Number.isInteger(Number(rowRaw)) ||
      !Number.isInteger(Number(colRaw)) ||
      Number(rowRaw) < 0 ||
      Number(rowRaw) > 7 ||
      Number(colRaw) < 0 ||
      Number(colRaw) > 7
    ) {
      violations.push(`ply ${plies + 1}: invalid square key "${key}"`);
    }
    ids.push(piece.id);
  }
  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    violations.push(`ply ${plies + 1}: duplicate piece id on the board`);
  }
}

/** Rule values for the Top/Bottom entry/exit boundary (independent of movegen). */
function isTopBottomUnlocked(state: GameState, face: FaceId, config: GameConfig): boolean {
  const kingdom = state.kingdoms[face];
  const boardMoves = kingdom === undefined ? 0 : kingdom.movesMade;
  return (
    boardMoves >= config.knightEdgeUnlockBoardMoves ||
    pliesPlayed(state) >= config.knightEdgeUnlockTotalPlies
  );
}

/**
 * Independent checks of the Top/Bottom entry/exit and backward-capture rules,
 * so the harness verifies the rule rather than re-running move generation.
 */
function checkEntryRules(
  state: GameState,
  move: Move,
  config: GameConfig,
  violations: string[],
): void {
  const piece = state.board[squareKey(move.from)];
  if (!piece) return;
  const to = move.to;
  const enteringTopBottom =
    (to.face === 'top' || to.face === 'bottom') && move.from.face !== to.face;
  const leavingTopBottom =
    (move.from.face === 'top' || move.from.face === 'bottom') &&
    to.face !== 'top' &&
    to.face !== 'bottom';

  if (enteringTopBottom) {
    if (piece.type === 'pawn') {
      violations.push(`ply ${pliesPlayed(state) + 1}: pawn may not enter ${to.face}`);
    } else if (piece.type === 'knight') {
      // Knights may use either entry side but must land on the middle rows
      // before the edge rows unlock.
      if (!isTopBottomUnlocked(state, to.face, config) && (to.row < 3 || to.row > 5)) {
        violations.push(
          `ply ${pliesPlayed(state) + 1}: knight entered ${to.face} edge row ${to.row} before unlock`,
        );
      }
    } else {
      // Non-Knights enter through their own starting side: White via Bottom,
      // Black via Top. Before the unlock they must also use their own rows.
      const ownFace: FaceId = piece.owner === 'white' ? 'bottom' : 'top';
      if (to.face !== ownFace) {
        violations.push(
          `ply ${pliesPlayed(state) + 1}: ${piece.owner} ${piece.type} entered ${to.face} instead of its own side ${ownFace}`,
        );
      } else if (
        config.sameSideEntryUntilUnlock &&
        !isTopBottomUnlocked(state, to.face, config)
      ) {
        const ownRows = piece.owner === 'white' ? to.row >= 6 : to.row <= 1;
        if (!ownRows) {
          violations.push(
            `ply ${pliesPlayed(state) + 1}: ${piece.owner} ${piece.type} cross-side entry onto ${to.face} row ${to.row} before unlock`,
          );
        }
      }
    }
  }

  if (leavingTopBottom) {
    const target = state.board[squareKey(to)];
    const capturing = target !== undefined && target.owner !== piece.owner;
    if (
      config.sameSideEntryUntilUnlock &&
      !isTopBottomUnlocked(state, move.from.face, config)
    ) {
      const ownSide = piece.owner === 'white' ? to.row >= 6 : to.row <= 1;
      if (!ownSide) {
        violations.push(
          `ply ${pliesPlayed(state) + 1}: ${piece.owner} ${piece.type} cross-side exit from ${move.from.face} onto row ${to.row} before unlock`,
        );
      }
    }
    if (config.backwardCaptureLock && capturing && !bothColorsOnTopBottom(state)) {
      violations.push(
        `ply ${pliesPlayed(state) + 1}: backward capture out of ${move.from.face} before both colours entered Top/Bottom`,
      );
    }
  }
}

/**
 * Deterministically self-play one bot-vs-bot game and check the rule invariants
 * after every ply. Pure: returns a report and never prints.
 *
 * Invariants collected into `violations`:
 * - piece-count conservation (successful captures remove exactly one piece),
 * - unique piece ids and well-formed square keys,
 * - `moveHistory` grows by exactly one per applied move,
 * - every kingdom's `movesMade` increments exactly once for the destination
 *   kingdom and never decreases,
 * - a piece on cooldown is never moved,
 * - no move is applied once the game is over,
 * - a `WON` kingdom never reverts and keeps its winner; `WON` has a winner and
 *   (under the default DRAW tie-breaker) at least 4 kingdoms,
 * - Top/Bottom entry/exit and the backward-capture gate follow the rules.
 */
export function runSelfPlay(options: SelfPlayOptions): SelfPlayReport {
  const { difficulty, seed } = options;
  const maxPlies = options.maxPlies ?? DEFAULT_SELFPLAY_MAX_PLIES;
  const config = options.config ?? DEFAULT_CONFIG;
  const random = mulberry32(seed);

  let state = options.setup ?? createStandardSetup();
  const violations: string[] = [];
  let plies = 0;
  let captures = 0;
  let stopReason: SelfPlayStopReason = 'max-plies';

  checkBoardInvariants(state, plies, violations);

  for (;;) {
    if (state.status === 'WON' || state.status === 'DRAW') {
      stopReason = 'game-over';
      break;
    }
    if (plies >= maxPlies) {
      stopReason = 'max-plies';
      break;
    }

    const before = state;
    const move = chooseBotMove(before, config, difficulty, random);
    if (move === null) {
      stopReason = 'no-moves';
      break;
    }

    // No move may be applied once the game is over (defensive: caught above).
    if (before.status === 'WON' || before.status === 'DRAW') {
      violations.push(`ply ${plies + 1}: applied a move while the game was already over`);
      break;
    }

    // The bot must pick a move the move generator actually returns.
    const legalMoves = generateMoves(before, move.from, config);
    if (!legalMoves.some((candidate) => sameMove(candidate, move))) {
      violations.push(`ply ${plies + 1}: chosen move ${describeMove(move)} is not in generateMoves`);
    }

    // A piece on cooldown must never move.
    if (isOnCooldown(before, move.pieceId)) {
      violations.push(`ply ${plies + 1}: moved piece ${move.pieceId} while on cooldown`);
    }

    checkEntryRules(before, move, config, violations);

    const piecesBefore = countPieces(before);
    const historyBefore = before.moveHistory.length;
    const outcome = applyMove(before, move, config);
    const after = outcome.state;
    plies += 1;
    if (outcome.captured !== null) captures += 1;

    // Piece-count conservation: a capture removes exactly one piece; castling
    // and promotion keep the count unchanged.
    const expectedCount = piecesBefore - (outcome.captured === null ? 0 : 1);
    const piecesAfter = countPieces(after);
    if (piecesAfter !== expectedCount) {
      violations.push(
        `ply ${plies}: piece count ${piecesBefore}->${piecesAfter} with ${outcome.captured === null ? 0 : 1} capture(s), expected ${expectedCount}`,
      );
    }

    if (after.moveHistory.length !== historyBefore + 1) {
      violations.push(
        `ply ${plies}: moveHistory length ${historyBefore}->${after.moveHistory.length}, expected ${historyBefore + 1}`,
      );
    }

    checkBoardInvariants(after, plies - 1, violations);

    for (const face of FACE_IDS) {
      const previous = before.kingdoms[face];
      const next = after.kingdoms[face];
      if (!previous || !next) {
        violations.push(`ply ${plies}: missing kingdom record for ${face}`);
        continue;
      }
      const expectedMoves = previous.movesMade + (face === move.to.face ? 1 : 0);
      if (next.movesMade < previous.movesMade) {
        violations.push(
          `ply ${plies}: kingdom ${face} movesMade decreased ${previous.movesMade}->${next.movesMade}`,
        );
      }
      if (next.movesMade !== expectedMoves) {
        violations.push(
          `ply ${plies}: kingdom ${face} movesMade ${previous.movesMade}->${next.movesMade}, expected ${expectedMoves}`,
        );
      }
      if (previous.state === 'WON') {
        if (next.state !== 'WON' || next.winner !== previous.winner) {
          violations.push(`ply ${plies}: kingdom ${face} reverted from WON (${String(previous.winner)})`);
        }
      } else if (next.state === 'WON' && next.winner === null) {
        violations.push(`ply ${plies}: kingdom ${face} became WON without a winner`);
      }
    }

    if (after.status === 'WON') {
      if (after.winner === null) {
        violations.push(`ply ${plies}: game status WON without a winner`);
      } else if (config.tieBreakerMode === 'DRAW') {
        const won = kingdomsWonBy(after, after.winner);
        if (won < 4) {
          violations.push(`ply ${plies}: game status WON with only ${won} kingdom(s)`);
        }
      }
    } else if (after.status === 'DRAW' && !after.isDraw) {
      violations.push(`ply ${plies}: game status DRAW without isDraw`);
    }

    state = after;
  }

  return {
    difficulty,
    seed,
    plies,
    captures,
    status: state.status,
    winner: state.winner,
    kingdomsWon: {
      white: kingdomsWonBy(state, 'white'),
      black: kingdomsWonBy(state, 'black'),
    },
    violations,
    stopReason,
  };
}
