import { isFaceId } from '../types';
import type { Direction, Square } from '../types';
import { stepCardinal } from '../cube/transitions';
import { getPiece } from './board';
import { BELT_ROWS, BELT_WIDTH, fromBelt, toBelt, wrapCol } from './belt';
import type { GameConfig } from './config';
import { isOnCooldown } from './cooldown';
import {
  canCrossBoundary,
  canEnterTopBottom,
  pliesPlayed,
} from './movement';
import { otherPlayer } from './turn';
import type { GameState, Move, Piece, PlayerColor } from './types';

type Delta = readonly [number, number];

const ROOK_DELTAS: readonly Delta[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const BISHOP_DELTAS: readonly Delta[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const KING_DELTAS: readonly Delta[] = [...ROOK_DELTAS, ...BISHOP_DELTAS];
const QUEEN_DELTAS: readonly Delta[] = [...ROOK_DELTAS, ...BISHOP_DELTAS];

const PERPENDICULAR: Record<Direction, readonly [Direction, Direction]> = {
  UP: ['LEFT', 'RIGHT'],
  DOWN: ['LEFT', 'RIGHT'],
  LEFT: ['UP', 'DOWN'],
  RIGHT: ['UP', 'DOWN'],
};

/**
 * All eight L-jump landings for a Knight on the closed cube surface. Used for
 * entry jumps onto Top/Bottom and by the UI to mark squares the entry rule
 * forbids.
 */
export function knightCubeJumps(from: Square): Square[] {
  const results: Square[] = [];
  const seen = new Set<string>();
  const dirs: readonly Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  for (const a of dirs) {
    const s1 = stepCardinal(from.face, from.row, from.col, a);
    const s2 = stepCardinal(s1.square.face, s1.square.row, s1.square.col, s1.direction);
    for (const b of PERPENDICULAR[s2.direction]) {
      const s3 = stepCardinal(s2.square.face, s2.square.row, s2.square.col, b).square;
      const key = `${s3.face}:${s3.row}:${s3.col}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(s3);
    }
  }
  return results;
}
const KNIGHT_DELTAS: readonly Delta[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

export interface MoveGenOptions {
  /** Include castling moves (default true). */
  readonly allowCastling?: boolean;
  /** Generate moves for a piece on cooldown (used by attack detection). */
  readonly ignoreCooldown?: boolean;
}

function rowOk(row: number): boolean {
  return row >= 0 && row < BELT_ROWS;
}

function sameSquare(a: Square, b: Square): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

function canOccupy(
  state: GameState,
  piece: Piece,
  from: Square,
  to: Square,
  config: GameConfig,
): boolean {
  const target = getPiece(state.board, to);
  if (target && target.owner === piece.owner) return false;
  if (to.face !== from.face && !canCrossBoundary(state, from.face, to.face, config)) return false;
  return true;
}

function pawnAttacks(piece: Piece, from: Square, target: Square): boolean {
  const bf = toBelt(from);
  const bt = toBelt(target);
  if (bf === null || bt === null) return false;
  const dir = piece.owner === 'white' ? -1 : 1;
  if (bt.row !== bf.row + dir) return false;
  let dc = bt.col - bf.col;
  dc = ((dc % BELT_WIDTH) + BELT_WIDTH) % BELT_WIDTH;
  if (dc > BELT_WIDTH / 2) dc -= BELT_WIDTH;
  return Math.abs(dc) === 1;
}

/** Whether `target` is attacked by any piece of `byPlayer`. */
export function isSquareAttacked(
  state: GameState,
  target: Square,
  byPlayer: PlayerColor,
  config: GameConfig,
): boolean {
  for (const [key, piece] of Object.entries(state.board)) {
    if (piece.owner !== byPlayer) continue;
    const [faceRaw, rowRaw, colRaw] = key.split(':');
    if (faceRaw === undefined || rowRaw === undefined || colRaw === undefined) continue;
    if (!isFaceId(faceRaw)) continue;
    const from: Square = { face: faceRaw, row: Number(rowRaw), col: Number(colRaw) };
    if (piece.type === 'pawn') {
      if (pawnAttacks(piece, from, target)) return true;
      continue;
    }
    const moves = generateMoves(state, from, config, { allowCastling: false, ignoreCooldown: true });
    if (moves.some((m) => sameSquare(m.to, target))) return true;
  }
  return false;
}

function generateCastling(
  state: GameState,
  piece: Piece,
  from: Square,
  config: GameConfig,
): Move[] {
  if (piece.hasMoved) return [];
  if (from.col !== 4) return [];

  const enemy = otherPlayer(piece.owner);
  const squareAt = (col: number): Square => ({ face: from.face, row: from.row, col });
  const empty = (col: number): boolean => getPiece(state.board, squareAt(col)) === undefined;
  const attacked = (col: number): boolean => isSquareAttacked(state, squareAt(col), enemy, config);
  const castlingMove = (to: Square, castling: 'kingside' | 'queenside'): Move => ({
    pieceId: piece.id,
    from,
    to,
    crossesFace: false,
    castling,
  });

  const result: Move[] = [];
  if (attacked(4)) return result;

  const kingsideRook = getPiece(state.board, squareAt(7));
  if (
    kingsideRook &&
    kingsideRook.type === 'rook' &&
    kingsideRook.owner === piece.owner &&
    !kingsideRook.hasMoved &&
    empty(5) &&
    empty(6) &&
    !attacked(5) &&
    !attacked(6)
  ) {
    result.push(castlingMove(squareAt(6), 'kingside'));
  }

  const queensideRook = getPiece(state.board, squareAt(0));
  if (
    queensideRook &&
    queensideRook.type === 'rook' &&
    queensideRook.owner === piece.owner &&
    !queensideRook.hasMoved &&
    empty(1) &&
    empty(2) &&
    empty(3) &&
    !attacked(3) &&
    !attacked(2)
  ) {
    result.push(castlingMove(squareAt(2), 'queenside'));
  }

  return result;
}

/**
 * True once both colours have at least one piece on the Top/Bottom faces. Until
 * then pieces on Top/Bottom may not capture "backwards" out onto the belt.
 */
function bothColorsOnTopBottom(state: GameState): boolean {
  let white = false;
  let black = false;
  for (const [key, piece] of Object.entries(state.board)) {
    const face = key.slice(0, key.indexOf(':'));
    if (face !== 'top' && face !== 'bottom') continue;
    if (piece.owner === 'white') white = true;
    else black = true;
    if (white && black) return true;
  }
  return false;
}

/**
 * Moves for a piece standing on the Top or Bottom face. These faces are plain
 * 8x8 boards: pieces slide/jump inside the face, and a cardinal move that leaves
 * an edge steps onto the adjacent belt face.
 */
function generateTopBottomMoves(
  state: GameState,
  piece: Piece,
  from: Square,
  config: GameConfig,
): Move[] {
  const moves: Move[] = [];
  const add = (to: Square): void => {
    moves.push({ pieceId: piece.id, from, to, crossesFace: from.face !== to.face });
  };
  const inFace = (r: number, c: number): boolean => r >= 0 && r < 8 && c >= 0 && c < 8;
  const own = (to: Square): boolean => {
    const target = getPiece(state.board, to);
    return target !== undefined && target.owner === piece.owner;
  };

  if (piece.type === 'knight') {
    for (const [dr, dc] of KNIGHT_DELTAS) {
      const r = from.row + dr;
      const c = from.col + dc;
      if (!inFace(r, c)) continue;
      const to: Square = { face: from.face, row: r, col: c };
      if (!own(to)) add(to);
    }
    return moves;
  }

  if (piece.type === 'pawn') {
    const dir = piece.owner === 'white' ? -1 : 1;
    const startRow = piece.owner === 'white' ? 6 : 1;
    const promotionRow = piece.owner === 'white' ? 0 : 7;
    const pushPawn = (to: Square): void => {
      const move: Move = { pieceId: piece.id, from, to, crossesFace: false };
      if (to.row === promotionRow) move.promotion = 'queen';
      moves.push(move);
    };
    const r = from.row + dir;
    if (inFace(r, from.col)) {
      const to: Square = { face: from.face, row: r, col: from.col };
      if (!getPiece(state.board, to)) {
        pushPawn(to);
        if (from.row === startRow) {
          const r2 = from.row + dir * 2;
          if (inFace(r2, from.col)) {
            const to2: Square = { face: from.face, row: r2, col: from.col };
            if (!getPiece(state.board, to2)) pushPawn(to2);
          }
        }
      }
    }
    for (const dc of [-1, 1]) {
      if (!inFace(r, from.col + dc)) continue;
      const to: Square = { face: from.face, row: r, col: from.col + dc };
      const target = getPiece(state.board, to);
      if (target && target.owner !== piece.owner) pushPawn(to);
    }
    return moves;
  }

  const deltas =
    piece.type === 'rook'
      ? ROOK_DELTAS
      : piece.type === 'bishop'
        ? BISHOP_DELTAS
        : piece.type === 'queen'
          ? QUEEN_DELTAS
          : KING_DELTAS;
  const sliding = piece.type !== 'king';

  for (const [dr, dc] of deltas) {
    let r = from.row + dr;
    let c = from.col + dc;
    let steps = 0;
    while (inFace(r, c) && steps < 8) {
      const to: Square = { face: from.face, row: r, col: c };
      if (own(to)) break;
      add(to);
      if (getPiece(state.board, to)) break;
      if (!sliding) break;
      r += dr;
      c += dc;
      steps += 1;
    }
    // Cardinal move off the edge: step onto the adjacent belt face.
    if (dr === 0 || dc === 0) {
      const dir: Direction = r < 0 ? 'UP' : r > 7 ? 'DOWN' : c < 0 ? 'LEFT' : 'RIGHT';
      const last: Square = {
        face: from.face,
        row: from.row + dr * steps,
        col: from.col + dc * steps,
      };
      const res = stepCardinal(last.face, last.row, last.col, dir).square;
      if (res.face !== from.face && !own(res)) {
        const target = getPiece(state.board, res);
        // No capturing backwards out of Top/Bottom until both colours are in,
        // unless the config disables that lock.
        const backwardLocked = config.backwardCaptureLock && !bothColorsOnTopBottom(state);
        if (target === undefined || !backwardLocked) {
          const srcUnlocked =
            (state.kingdoms[from.face]?.movesMade ?? 0) >= config.knightEdgeUnlockBoardMoves ||
            pliesPlayed(state) >= config.knightEdgeUnlockTotalPlies;
          const sameSide =
            !config.sameSideEntryUntilUnlock ||
            (piece.owner === 'white' ? res.row >= 6 : res.row <= 1);
          if (srcUnlocked || sameSide) add(res);
        }
      }
    }
  }
  return moves;
}

/** Whether the active player has at least one legal move (stalemate check). */
export function hasLegalMoves(state: GameState, config: GameConfig): boolean {
  for (const [key, piece] of Object.entries(state.board)) {
    if (piece.owner !== state.activePlayer) continue;
    const [faceRaw, rowRaw, colRaw] = key.split(':');
    if (faceRaw === undefined || rowRaw === undefined || colRaw === undefined) continue;
    if (!isFaceId(faceRaw)) continue;
    const from: Square = { face: faceRaw, row: Number(rowRaw), col: Number(colRaw) };
    if (generateMoves(state, from, config, { allowCastling: false }).length > 0) return true;
  }
  return false;
}

/**
 * Extra moves that let a belt King/Rook/Queen slide through its own starting
 * edge onto the Top or Bottom kingdom (the entry rule lives in
 * canEnterTopBottom). The belt ray itself stops at the edge.
 */
function addTopBottomEntryMoves(
  moves: Move[],
  state: GameState,
  piece: Piece,
  from: Square,
  config: GameConfig,
): void {
  if (piece.type !== 'rook' && piece.type !== 'queen' && piece.type !== 'king') return;
  const oneStep = piece.type === 'king';
  for (const dir of ['UP', 'DOWN'] as const) {
    let cur: Square = from;
    let d: Direction = dir;
    for (let i = 0; i < 32; i += 1) {
      const res = stepCardinal(cur.face, cur.row, cur.col, d);
      const next = res.square;
      const target = getPiece(state.board, next);
      if (next.face === 'top' || next.face === 'bottom') {
        if (!canEnterTopBottom(state, piece, next, config)) break;
        if (target && target.owner === piece.owner) break;
        moves.push({ pieceId: piece.id, from, to: next, crossesFace: true });
        if (target) break;
        cur = next;
        d = res.direction;
        if (oneStep) break;
        continue;
      }
      // Still inside the belt: only walk through empty squares to the edge.
      if (target) break;
      cur = next;
      d = res.direction;
      if (oneStep) break;
    }
  }
}

/**
 * Pseudo-legal moves for the piece on `from`.
 *
 * Movement is defined on the belt cylinder: horizontal steps wrap around the
 * four kingdoms (north→east→south→west→north); vertical steps stop at the top
 * and bottom rims (Top/Bottom are ignored). Knights, bishops, rooks, queens and
 * kings all extend across the ring; pawns move straight within a kingdom but
 * their diagonal captures may wrap.
 *
 * Kings also get standard castling when the King and Rook are unmoved, the path
 * is empty, and the King does not start in, pass through, or land on check.
 */
export function generateMoves(
  state: GameState,
  from: Square,
  config: GameConfig,
  options: MoveGenOptions = {},
): Move[] {
  const piece = getPiece(state.board, from);
  if (!piece) return [];
  if (!options.ignoreCooldown && isOnCooldown(state, piece.id)) return [];
  if (from.face === 'top' || from.face === 'bottom') {
    return generateTopBottomMoves(state, piece, from, config);
  }
  const belt = toBelt(from);
  if (belt === null) return [];

  const moves: Move[] = [];
  const push = (to: Square): void => {
    moves.push({ pieceId: piece.id, from, to, crossesFace: from.face !== to.face });
  };

  if (piece.type === 'knight') {
    for (const [dr, dc] of KNIGHT_DELTAS) {
      const row = belt.row + dr;
      if (!rowOk(row)) continue;
      const to = fromBelt({ row, col: wrapCol(belt.col + dc) });
      if (canOccupy(state, piece, from, to, config)) push(to);
    }
    // Jump entries onto the Top/Bottom kingdoms: own side is free, the opposite
    // side is gated by canEnterTopBottom (config knightEdgeUnlock* thresholds).
    for (const landing of knightCubeJumps(from)) {
      if (landing.face !== 'top' && landing.face !== 'bottom') continue;
      if (!canEnterTopBottom(state, piece, landing, config)) continue;
      const target = getPiece(state.board, landing);
      if (target && target.owner === piece.owner) continue;
      push(landing);
    }
    return moves;
  }

  if (piece.type === 'pawn') {
    const dir = piece.owner === 'white' ? -1 : 1;
    const startRow = piece.owner === 'white' ? 6 : 1;
    const promotionRow = piece.owner === 'white' ? 0 : 7;
    const pushPawn = (to: Square): void => {
      const move: Move = { pieceId: piece.id, from, to, crossesFace: from.face !== to.face };
      if (to.row === promotionRow) move.promotion = 'queen';
      moves.push(move);
    };

    const oneRow = belt.row + dir;
    if (rowOk(oneRow)) {
      const one = fromBelt({ row: oneRow, col: belt.col });
      if (!getPiece(state.board, one)) {
        pushPawn(one);
        if (belt.row === startRow) {
          const twoRow = belt.row + dir * 2;
          if (rowOk(twoRow)) {
            const two = fromBelt({ row: twoRow, col: belt.col });
            if (!getPiece(state.board, two)) pushPawn(two);
          }
        }
      }
    }
    for (const dc of [-1, 1]) {
      const row = belt.row + dir;
      if (!rowOk(row)) continue;
      const to = fromBelt({ row, col: wrapCol(belt.col + dc) });
      const target = getPiece(state.board, to);
      if (target && target.owner !== piece.owner && canOccupy(state, piece, from, to, config)) {
        pushPawn(to);
      }
    }

    // En passant: capture an adjacent pawn that just double-stepped.
    const ep = state.enPassantTarget;
    if (ep !== undefined) {
      const epBelt = toBelt(ep);
      if (epBelt !== null && epBelt.row === belt.row + dir) {
        for (const dc of [-1, 1]) {
          if (wrapCol(belt.col + dc) !== epBelt.col) continue;
          const victimSquare: Square = { face: from.face, row: from.row, col: ep.col };
          const victim = getPiece(state.board, victimSquare);
          if (victim && victim.owner !== piece.owner && victim.type === 'pawn') {
            const move: Move = {
              pieceId: piece.id,
              from,
              to: ep,
              crossesFace: from.face !== ep.face,
            };
            move.enPassant = true;
            moves.push(move);
          }
        }
      }
    }
    return moves;
  }

  if (piece.type === 'king' && options.allowCastling !== false) {
    for (const move of generateCastling(state, piece, from, config)) moves.push(move);
  }

  const deltas =
    piece.type === 'rook' ? ROOK_DELTAS : piece.type === 'bishop' ? BISHOP_DELTAS : KING_DELTAS;
  const sliding = piece.type === 'rook' || piece.type === 'bishop' || piece.type === 'queen';

  for (const [dr, dc] of deltas) {
    let row = belt.row + dr;
    let col = belt.col + dc;
    let steps = 0;
    while (rowOk(row) && steps < BELT_WIDTH) {
      const to = fromBelt({ row, col: wrapCol(col) });
      if (!canOccupy(state, piece, from, to, config)) break;
      push(to);
      if (getPiece(state.board, to)) break; // capture ends the ray
      if (!sliding) break;
      row += dr;
      col += dc;
      steps += 1;
    }
  }
  addTopBottomEntryMoves(moves, state, piece, from, config);
  return moves;
}
