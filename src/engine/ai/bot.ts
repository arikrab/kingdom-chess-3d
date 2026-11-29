import { isFaceId } from '../types';
import type { Square } from '../types';
import { applyMove } from '../game/apply-move';
import { squareKey } from '../game/board';
import type { GameConfig } from '../game/config';
import { generateMoves, isSquareAttacked } from '../game/movegen';
import type { GameState, Move, PieceType, PlayerColor } from '../game/types';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'extreme';

const VALUE: Record<PieceType, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 1000,
};

function parseSquare(key: string): Square | null {
  const [faceRaw, rowRaw, colRaw] = key.split(':');
  if (faceRaw === undefined || rowRaw === undefined || colRaw === undefined) return null;
  if (!isFaceId(faceRaw)) return null;
  return { face: faceRaw, row: Number(rowRaw), col: Number(colRaw) };
}

function collectMoves(state: GameState, config: GameConfig): Move[] {
  const moves: Move[] = [];
  for (const [key, piece] of Object.entries(state.board)) {
    if (piece.owner !== state.activePlayer) continue;
    const from = parseSquare(key);
    if (!from) continue;
    // Castling checks are expensive and irrelevant for bot scoring.
    for (const move of generateMoves(state, from, config, { allowCastling: false })) {
      moves.push(move);
    }
  }
  return moves;
}

function material(state: GameState, owner: PlayerColor): number {
  let sum = 0;
  for (const piece of Object.values(state.board)) {
    if (piece.owner === owner) sum += VALUE[piece.type];
  }
  return sum;
}

/** Highest-value piece `byPlayer` could capture on its next move. */
function bestCaptureValue(state: GameState, config: GameConfig, byPlayer: PlayerColor): number {
  let best = 0;
  for (const [key, piece] of Object.entries(state.board)) {
    if (piece.owner !== byPlayer) continue;
    const from = parseSquare(key);
    if (!from) continue;
    for (const move of generateMoves(state, from, config, { allowCastling: false })) {
      const target = state.board[squareKey(move.to)];
      if (target && target.owner !== byPlayer) {
        const value = VALUE[target.type];
        if (value > best) best = value;
        if (best >= 1000) return best;
      }
    }
  }
  return best;
}

function randomPick<T>(items: readonly T[], random: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(random() * items.length)];
}

/**
 * Choose a move for the active player.
 *
 * - easy:    uniform random legal move
 * - medium:  best immediate capture (random among ties), else random
 * - hard:    material + "don't hang the moved piece" on the best captures
 * - extreme: 2-ply: material, plus subtract the opponent's best immediate
 *            capture, evaluated on a wider candidate set
 *
 * `random` is injectable so callers (the self-play harness, tests) can make the
 * bot fully deterministic from a seeded RNG.
 */
export function chooseBotMove(
  state: GameState,
  config: GameConfig,
  difficulty: BotDifficulty,
  random: () => number = Math.random,
): Move | null {
  const moves = collectMoves(state, config);
  if (moves.length === 0) return null;
  if (difficulty === 'easy') return randomPick(moves, random) ?? null;

  const scored = moves.map((move) => {
    const target = state.board[squareKey(move.to)];
    const capture = target ? VALUE[target.type] : 0;
    const promo = move.promotion !== undefined ? VALUE[move.promotion] : 0;
    return { move, capture, cheap: capture + promo };
  });

  if (difficulty === 'medium') {
    scored.sort((a, b) => b.cheap - a.cheap);
    const best = scored[0];
    if (!best) return null;
    const topTier = scored.filter((candidate) => candidate.cheap === best.cheap);
    return (randomPick(topTier, random) ?? best).move;
  }

  scored.sort((a, b) => b.cheap - a.cheap);
  const limit = difficulty === 'hard' ? 18 : 26;
  const candidates = scored.slice(0, limit);
  const bot = state.activePlayer;
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestMove = candidates[0]?.move ?? moves[0] ?? null;

  for (const candidate of candidates) {
    const after = applyMove(state, candidate.move, config).state;
    const opponent = after.activePlayer;
    let score = material(after, bot) - material(after, opponent);
    if (difficulty === 'hard') {
      const placed = after.board[squareKey(candidate.move.to)];
      if (placed && isSquareAttacked(after, candidate.move.to, opponent, config)) {
        score -= VALUE[placed.type] * 0.9;
      }
      score += candidate.capture * 0.4;
    } else {
      score -= bestCaptureValue(after, config, opponent) * 0.85;
      score += candidate.capture * 0.5;
      score += random() * 0.02;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = candidate.move;
    }
  }
  return bestMove;
}
