import {
  applyMove,
  generateMoves,
  isFaceId,
  KNIGHT_EDGE_UNLOCK_BOARD_MOVES,
  KNIGHT_EDGE_UNLOCK_TOTAL_PLIES,
  pliesPlayed,
  squareKey,
} from '../../engine';
import type { FaceId, GameConfig, GameState, Move, Piece, PieceType, Square } from '../../engine';

const FILLED: Record<PieceType, string> = {
  king: '♚',
  queen: '♛',
  rook: '♜',
  bishop: '♝',
  knight: '♞',
  pawn: '♟',
};

const FACE_ABBR: Record<FaceId, string> = {
  north: 'N',
  east: 'E',
  south: 'S',
  west: 'W',
  top: 'T',
  bottom: 'B',
};

function sameSquare(a: Square, b: Square): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

function label(square: Square): string {
  return `${FACE_ABBR[square.face]}${String.fromCharCode(97 + square.col)}${8 - square.row}`;
}

export interface GameController {
  readonly element: HTMLElement;
  onTap(square: Square): void;
  getState(): GameState;
  /** Replace the whole position (used by the rule-test runner). */
  loadState(next: GameState): void;
  /** Apply an already-legal move and refresh the UI (used by the test runner). */
  playMove(move: Move): void;
  dispose(): void;
}

/**
 * Interactive board layer: renders pieces on the cube, lets the player select
 * a piece to see its legal moves, applies moves on click, and records a move log.
 */
export function createGameController(options: {
  cube: HTMLElement;
  config: GameConfig;
  state: GameState;
}): GameController {
  const { cube, config } = options;
  let state = options.state;
  let selected: Square | null = null;
  let legalMoves: Move[] = [];

  const element = document.createElement('div');
  element.className = 'move-log';
  const title = document.createElement('div');
  title.className = 'move-log-title';
  title.textContent = 'Move log';
  const list = document.createElement('ol');
  list.className = 'move-log-list';
  element.append(title, list);

  function squareEl(square: Square): HTMLElement | null {
    return cube.querySelector<HTMLElement>(
      `.face[data-face="${square.face}"] .board-square[data-row="${square.row}"][data-col="${square.col}"]`,
    );
  }

  function faceEl(face: FaceId): HTMLElement | null {
    return cube.querySelector<HTMLElement>(`.face[data-face="${face}"]`);
  }

  function allSquares(): HTMLElement[] {
    return Array.from(cube.querySelectorAll<HTMLElement>('.board-square'));
  }

  function clearHighlights(): void {
    for (const el of allSquares()) {
      el.classList.remove('move-target', 'move-capture', 'is-selected');
    }
  }

  function renderPieces(): void {
    // Pieces are direct children of the face so their 3D billboard transform is
    // not flattened by the grid/square nesting.
    for (const el of cube.querySelectorAll('.piece')) el.remove();
    for (const [key, piece] of Object.entries(state.board)) {
      const [faceRaw, rowRaw, colRaw] = key.split(':');
      if (faceRaw === undefined || rowRaw === undefined || colRaw === undefined) continue;
      if (!isFaceId(faceRaw)) continue;
      const face = faceEl(faceRaw);
      if (!face) continue;
      const row = Number(rowRaw);
      const col = Number(colRaw);
      const span = document.createElement('span');
      span.className = `piece ${piece.owner}`;
      span.textContent = FILLED[piece.type];
      // Centred on the tile (the glyph is centred, so it reads centred from above).
      span.style.left = `${col * 12.5}%`;
      span.style.top = `${row * 12.5}%`;
      face.appendChild(span);
    }
  }

  /**
   * Knight edge-entry unlock counter on the Top and Bottom kingdoms. The edge
   * ranks open when either KNIGHT_EDGE_UNLOCK_BOARD_MOVES moves have been made
   * in that kingdom, or KNIGHT_EDGE_UNLOCK_TOTAL_PLIES total plies have been
   * played — whichever comes first.
   */
  function renderUnlockCounters(): void {
    for (const el of cube.querySelectorAll('.kingdom-unlock')) el.remove();
    const plies = pliesPlayed(state);
    for (const face of ['top', 'bottom'] as const) {
      const host = cube.querySelector<HTMLElement>(`.face[data-face="${face}"]`);
      if (!host) continue;
      const boardMoves = state.kingdoms[face]?.movesMade ?? 0;
      const unlocked =
        boardMoves >= KNIGHT_EDGE_UNLOCK_BOARD_MOVES ||
        plies >= KNIGHT_EDGE_UNLOCK_TOTAL_PLIES;
      const badge = document.createElement('div');
      badge.className = `kingdom-unlock${unlocked ? ' is-unlocked' : ''}`;
      const icon = document.createElement('span');
      icon.className = 'kingdom-unlock-icon';
      icon.textContent = '♞';
      const count = document.createElement('span');
      count.className = 'kingdom-unlock-count';
      count.textContent = unlocked
        ? 'edge open'
        : `${Math.min(boardMoves, KNIGHT_EDGE_UNLOCK_BOARD_MOVES)}/${KNIGHT_EDGE_UNLOCK_BOARD_MOVES} · ${Math.min(plies, KNIGHT_EDGE_UNLOCK_TOTAL_PLIES)}/${KNIGHT_EDGE_UNLOCK_TOTAL_PLIES}`;
      badge.append(icon, count);
      const ownColor = face === 'top' ? 'Black' : 'White';
      const otherColor = face === 'top' ? 'White' : 'Black';
      badge.title = unlocked
        ? `${otherColor} Knights may now enter the edge ranks (1–2 / 7–8) here; ${ownColor} Knights enter freely`
        : `${otherColor} Knights may only enter the middle ranks (4–6) here until ${KNIGHT_EDGE_UNLOCK_BOARD_MOVES} moves in this kingdom or ${KNIGHT_EDGE_UNLOCK_TOTAL_PLIES} total moves; ${ownColor} Knights enter freely`;
      host.appendChild(badge);
    }
  }

  function highlight(): void {
    clearHighlights();
    if (selected) squareEl(selected)?.classList.add('is-selected');
    for (const move of legalMoves) {
      const el = squareEl(move.to);
      if (!el) continue;
      const isCapture = state.board[squareKey(move.to)] !== undefined;
      el.classList.add(isCapture ? 'move-capture' : 'move-target');
    }
  }

  function appendLog(piece: Piece, move: Move, captured: boolean): void {
    const item = document.createElement('li');
    item.textContent = `${FILLED[piece.type]} ${label(move.from)}→${label(move.to)}${captured ? ' ×' : ''}`;
    list.appendChild(item);
  }

  function applyAndRender(move: Move): void {
    const movingPiece = state.board[squareKey(move.from)];
    if (!movingPiece) return;
    const captured = state.board[squareKey(move.to)] !== undefined || move.enPassant === true;
    state = applyMove(state, move, config).state;
    selected = null;
    legalMoves = [];
    renderPieces();
    renderUnlockCounters();
    highlight();
    appendLog(movingPiece, move, captured);
  }

  function onTap(square: Square): void {
    const move = legalMoves.find((m) => sameSquare(m.to, square));
    if (move) {
      applyAndRender(move);
      return;
    }

    const piece = state.board[squareKey(square)];
    if (piece && piece.owner === state.activePlayer) {
      selected = square;
      legalMoves = generateMoves(state, square, config);
      highlight();
      return;
    }

    selected = null;
    legalMoves = [];
    highlight();
  }

  renderPieces();
  renderUnlockCounters();
  highlight();

  return {
    element,
    onTap,
    getState: () => state,
    loadState: (next: GameState) => {
      state = next;
      selected = null;
      legalMoves = [];
      list.replaceChildren();
      renderPieces();
      renderUnlockCounters();
      highlight();
    },
    playMove: (move: Move) => applyAndRender(move),
    dispose: () => {
      /* no listeners outside this module */
    },
  };
}
