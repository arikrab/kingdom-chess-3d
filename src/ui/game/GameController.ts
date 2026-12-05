import {
  agreeDraw,
  applyMove,
  canEnterTopBottom,
  chooseBotMove,
  cooldownFor,
  describeMove,
  hasLegalMoves,
  generateMoves,
  FACE_IDS,
  isFaceId,
  knightCubeJumps,
  pliesPlayed,
  resign,
  squareKey,
} from '../../engine';
import type { BotDifficulty, FaceId, GameConfig, GameState, Move, PieceType, PlayerColor, Square } from '../../engine';
import { pieceIconSvg } from './pieceIcons';

const FILLED: Record<PieceType, string> = {
  king: '♚',
  queen: '♛',
  rook: '♜',
  bishop: '♝',
  knight: '♞',
  pawn: '♟',
};

function sameSquare(a: Square, b: Square): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

/** Stable per-piece visual variation so the set does not look mechanically flat. */
function hashString(value: string): number {
  let h = 2166136261;
  for (const ch of value) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function jitter(id: string, salt: number, range: number): number {
  const h = hashString(`${id}:${salt}`);
  return ((h % 2000) / 1000 - 1) * range;
}

const PROMOTION_CHOICES: readonly { type: PieceType; glyph: string; label: string }[] = [
  { type: 'queen', glyph: '♛', label: 'Queen' },
  { type: 'rook', glyph: '♜', label: 'Rook' },
  { type: 'bishop', glyph: '♝', label: 'Bishop' },
  { type: 'knight', glyph: '♞', label: 'Knight' },
];

export interface GameController {
  readonly element: HTMLElement;
  onTap(square: Square): void;
  getState(): GameState;
  /** Replace the whole position (used by the rule-test runner). */
  loadState(next: GameState): void;
  /** Apply an already-legal move and refresh the UI (used by the test runner). */
  playMove(move: Move): void;
  /** Switch between hot-seat (bot null) and a bot opponent. */
  setMode(mode: { bot: { color: PlayerColor; difficulty: BotDifficulty } | null }): void;
  /** Rule-test mode: suppress the "no legal moves" draw overlay for sparse demos. */
  setTestMode(enabled: boolean): void;
  /** Toggle the in-game menu (Android back button / Escape). */
  toggleInGameMenu(): void;
  /** Close the in-game menu (if open). */
  closeInGameMenu(): void;
  /** Switch between local and server-driven (online) play. */
  setOnlineMode(mode: { online: boolean; color: PlayerColor | null }): void;
  /** Apply the server's authoritative state (online). */
  applyRemoteState(next: GameState, reason?: string): void;
  /** Online: show/accept-decline UI when the opponent offers a draw. */
  showDrawOffer(fromName?: string): void;
  hideDrawOffer(): void;
  /** Apply new rule settings (takes effect immediately; call before a new game). */
  setConfig(config: GameConfig): void;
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
  bot?: { color: PlayerColor; difficulty: BotDifficulty } | null;
  /** Online match: the in-game menu offers only Resign/Draw (no back to menu). */
  online?: boolean;
  /** Online: send the chosen move to the server instead of applying it locally. */
  onMoveRequest?: (move: Move) => void;
  /** Online: resign request. */
  onResign?: () => void;
  /** Online: offer a draw to the opponent. */
  onDrawOffer?: () => void;
  /** Online: accept the opponent's draw offer. */
  onDrawAccept?: () => void;
  /** Online: decline the opponent's draw offer. */
  onDrawDecline?: () => void;
  /** Notified after every applied move (used to highlight the last plane). */
  onMove?: (move: Move) => void;
  /** Game-over overlay actions. */
  onRematch?: () => void;
  onMainMenu?: () => void;
  /** Double-tap on an empty square — lock/focus that kingdom on the board. */
  onEmptyDoubleTap?: (square: Square) => void;
  /** Called once each time a game ends (for ads, analytics, ...). */
  onGameOver?: () => void;
  /** Notified after every state change (for save/resume). */
  onStateChange?: (
    state: GameState,
    bot: { color: PlayerColor; difficulty: BotDifficulty } | null,
    testMode: boolean,
  ) => void;
}): GameController {
  const { cube } = options;
  let config = options.config;
  let state = options.state;
  let lastMove: Move | null = null;
  /** How the current game ended, when it was not a King capture (resign/draw). */
  let resultReason: 'resignation' | 'draw' | null = null;
  let bot: { color: PlayerColor; difficulty: BotDifficulty } | null = options.bot ?? null;
  let online = options.online === true;
  /** The local player's colour while online (null = local/hot-seat). */
  let localColor: PlayerColor | null = null;
  let botThinking = false;
  let gameOverNotified = false;

  function notifyGameOver(): void {
    if (gameOverNotified) return;
    gameOverNotified = true;
    options.onGameOver?.();
  }

  function notifyStateChange(): void {
    options.onStateChange?.(state, bot, testMode);
  }
  let botTimer: number | undefined;
  let testMode = false;
  let selected: Square | null = null;
  let legalMoves: Move[] = [];
  /** Snapshots taken before each applied move, for the Undo button. */
  const undoStack: GameState[] = [];

  const element = document.createElement('div');
  element.className = 'move-log';
  const title = document.createElement('div');
  title.className = 'move-log-title';
  title.textContent = 'Move log';
  const list = document.createElement('ol');
  list.className = 'move-log-list';
  const turnBadge = document.createElement('div');
  turnBadge.className = 'turn-badge';
  const logHead = document.createElement('div');
  logHead.className = 'move-log-head';
  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'undo-btn';
  undoBtn.dataset.arrange = 'game:undo';
  undoBtn.textContent = '↶ Undo';
  undoBtn.addEventListener('click', () => undo());

  // Collapsible move log: on phones the growing list covers the board, so the
  // header can fold it away. The choice is remembered per device.
  const MOVE_LOG_COLLAPSED_KEY = 'kingdoms.moveLogCollapsed';
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'move-log-toggle';
  const applyCollapsed = (collapsed: boolean): void => {
    element.classList.toggle('is-collapsed', collapsed);
    toggleBtn.textContent = collapsed ? '▸' : '▾';
    toggleBtn.title = collapsed ? 'Expand move log' : 'Collapse move log';
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  };
  let logCollapsed = false;
  try {
    logCollapsed = window.localStorage.getItem(MOVE_LOG_COLLAPSED_KEY) === '1';
  } catch {
    /* storage unavailable */
  }
  toggleBtn.addEventListener('click', () => {
    logCollapsed = !element.classList.contains('is-collapsed');
    applyCollapsed(logCollapsed);
    try {
      window.localStorage.setItem(MOVE_LOG_COLLAPSED_KEY, logCollapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  });
  applyCollapsed(logCollapsed);
  logHead.append(title, undoBtn, toggleBtn);
  const gameActions = document.createElement('div');
  gameActions.className = 'game-actions';
  const drawBtn = document.createElement('button');
  drawBtn.type = 'button';
  drawBtn.className = 'action-btn';
  drawBtn.dataset.arrange = 'game:draw';
  drawBtn.textContent = '½ Draw';
  drawBtn.title = 'Both players agree to a draw (2-player games only)';
  drawBtn.addEventListener('click', () => requestConfirm('draw'));
  const resignBtn = document.createElement('button');
  resignBtn.type = 'button';
  resignBtn.className = 'action-btn action-btn-danger';
  resignBtn.dataset.arrange = 'game:resign';
  resignBtn.textContent = '⚑ Resign';
  resignBtn.title = 'Resign the game';
  resignBtn.addEventListener('click', () => requestConfirm('resign'));
  gameActions.append(drawBtn, resignBtn);
  // The move log stays a pure log book; game actions live in the in-game menu
  // (Android back button / Escape toggles it instead of leaving the app).
  element.append(logHead, turnBadge, list);

  const inGameMenu = document.createElement('div');
  inGameMenu.className = 'in-game-menu';
  inGameMenu.hidden = true;
  const inGameCard = document.createElement('div');
  inGameCard.className = 'in-game-card';
  const inGameTitle = document.createElement('div');
  inGameTitle.className = 'in-game-title';
  inGameTitle.textContent = 'Game menu';
  const continueBtn = document.createElement('button');
  continueBtn.type = 'button';
  continueBtn.className = 'action-btn';
  continueBtn.textContent = '▶ Continue';
  continueBtn.addEventListener('click', () => setInGameMenuOpen(false));
  const backToMenuBtn = document.createElement('button');
  backToMenuBtn.type = 'button';
  backToMenuBtn.className = 'action-btn';
  backToMenuBtn.textContent = '⌂ Back to menu';
  backToMenuBtn.hidden = options.online === true;
  backToMenuBtn.addEventListener('click', () => {
    setInGameMenuOpen(false);
    options.onMainMenu?.();
  });
  inGameCard.append(inGameTitle, continueBtn, gameActions, backToMenuBtn);
  inGameMenu.append(inGameCard);
  document.body.append(inGameMenu);

  let inGameMenuOpen = false;

  function setInGameMenuOpen(open: boolean): void {
    inGameMenuOpen = open;
    inGameMenu.hidden = !open;
    if (!open) resetConfirm();
  }

  function toggleInGameMenu(): void {
    // Nothing to manage once the result overlay is up.
    if (isGameOver()) return;
    setInGameMenuOpen(!inGameMenuOpen);
  }

  function closeInGameMenu(): void {
    setInGameMenuOpen(false);
  }

  // Online only: accept/decline the opponent's draw offer.
  const drawOfferEl = document.createElement('div');
  drawOfferEl.className = 'draw-offer';
  drawOfferEl.hidden = true;
  const drawOfferText = document.createElement('span');
  drawOfferText.textContent = 'Your opponent offers a draw';
  const drawAcceptBtn = document.createElement('button');
  drawAcceptBtn.type = 'button';
  drawAcceptBtn.className = 'action-btn';
  drawAcceptBtn.textContent = 'Accept';
  drawAcceptBtn.addEventListener('click', () => {
    drawOfferEl.hidden = true;
    options.onDrawAccept?.();
  });
  const drawDeclineBtn = document.createElement('button');
  drawDeclineBtn.type = 'button';
  drawDeclineBtn.className = 'action-btn';
  drawDeclineBtn.textContent = 'Decline';
  drawDeclineBtn.addEventListener('click', () => {
    drawOfferEl.hidden = true;
    options.onDrawDecline?.();
  });
  drawOfferEl.append(drawOfferText, drawAcceptBtn, drawDeclineBtn);
  document.body.append(drawOfferEl);

  function showDrawOffer(fromName = 'Your opponent'): void {
    drawOfferText.textContent = `${fromName} offers a draw`;
    drawOfferEl.hidden = false;
  }

  function hideDrawOffer(): void {
    drawOfferEl.hidden = true;
  }

  /** Enable/disable server-driven play (and the in-game menu's back button). */
  function setOnlineMode(mode: { online: boolean; color: PlayerColor | null }): void {
    online = mode.online;
    localColor = mode.color;
    backToMenuBtn.hidden = online;
    if (!online) hideDrawOffer();
  }

  /**
   * Replace the position with the server's authoritative state (online play).
   * `reason` is the server's end reason when the game is over.
   */
  function applyRemoteState(next: GameState, reason?: string): void {
    state = next;
    selected = null;
    legalMoves = [];
    lastMove = next.moveHistory[next.moveHistory.length - 1] ?? null;
    gameOverNotified = false;
    resultReason = reason === 'resign' ? 'resignation' : reason === 'draw' ? 'draw' : null;
    rebuildLog();
    renderPieces();
    renderKingdomOwners();
    renderLastMove();
    renderUnlockCounters();
    renderKingdomCooldowns();
    renderPortals();
    highlight();
    renderUndo();
    renderActions();
    renderTurn();
    renderGameOver(false);
  }

  const promotionBar = document.createElement('div');
  promotionBar.className = 'promotion-bar';
  promotionBar.hidden = true;
  document.body.append(promotionBar);

  const winToast = document.createElement('div');
  winToast.className = 'win-toast';
  winToast.hidden = true;
  document.body.append(winToast);
  let toastTimer: number | undefined;

  const gameOverEl = document.createElement('div');
  gameOverEl.className = 'game-over';
  gameOverEl.hidden = true;
  document.body.append(gameOverEl);

  function isGameOver(): boolean {
    return (
      state.status === 'WON' ||
      state.status === 'DRAW' ||
      state.isDraw ||
      state.winner !== null
    );
  }

  function kingdomScore(color: PlayerColor): number {
    return FACE_IDS.filter((face) => state.kingdoms[face]?.winner === color).length;
  }

  // Resign / Draw ask for a second click (a mis-tap should not end the game).
  let pendingConfirm: 'resign' | 'draw' | null = null;
  let confirmTimer: number | undefined;

  function resetConfirm(): void {
    if (confirmTimer !== undefined) window.clearTimeout(confirmTimer);
    confirmTimer = undefined;
    pendingConfirm = null;
    drawBtn.textContent = '½ Draw';
    resignBtn.textContent = '⚑ Resign';
    drawBtn.classList.remove('is-confirming');
    resignBtn.classList.remove('is-confirming');
  }

  function requestConfirm(kind: 'resign' | 'draw'): void {
    if (pendingConfirm === kind) {
      resetConfirm();
      if (kind === 'resign') resignNow();
      else agreeDrawNow();
      return;
    }
    resetConfirm();
    pendingConfirm = kind;
    const button = kind === 'resign' ? resignBtn : drawBtn;
    button.textContent = kind === 'resign' ? 'Confirm ⚑ resign' : 'Confirm ½ draw';
    button.classList.add('is-confirming');
    confirmTimer = window.setTimeout(resetConfirm, 4000);
  }

  function renderActions(): void {
    // The bot never agrees to a draw, so Draw is a 2-player-only action.
    drawBtn.hidden = bot !== null;
    resetConfirm();
  }

  function finishWithResult(): void {
    cancelBot();
    selected = null;
    legalMoves = [];
    promotionBar.hidden = true;
    renderPieces();
    renderKingdomOwners();
    renderUnlockCounters();
    renderKingdomCooldowns();
    renderPortals();
    highlight();
    renderTurn();
    renderGameOver(false);
    renderUndo();
    notifyStateChange();
  }

  function agreeDrawNow(): void {
    if (online) {
      options.onDrawOffer?.();
      return;
    }
    if (bot !== null || state.status !== 'PLAYING') return;
    resultReason = 'draw';
    state = agreeDraw(state);
    finishWithResult();
  }

  function resignNow(): void {
    if (online) {
      options.onResign?.();
      return;
    }
    if (state.status !== 'PLAYING') return;
    const resigner = bot !== null ? (bot.color === 'white' ? 'black' : 'white') : state.activePlayer;
    resultReason = 'resignation';
    state = resign(state, resigner);
    finishWithResult();
  }

  function renderGameOver(noMoves: boolean): void {
    if (!isGameOver() && !noMoves) {
      gameOverEl.hidden = true;
      return;
    }
    setInGameMenuOpen(false);
    gameOverEl.replaceChildren();
    const card = document.createElement('div');
    card.className = 'game-over-card';
    const heading = document.createElement('div');
    heading.className = 'game-over-title';
    const sub = document.createElement('div');
    sub.className = 'game-over-sub';
    const score = `Kingdoms ${kingdomScore('white')}–${kingdomScore('black')}`;
    if (state.status === 'WON' && state.winner) {
      heading.textContent = `${state.winner === 'white' ? 'White' : 'Black'} wins`;
      sub.textContent = resultReason === 'resignation' ? `Resignation · ${score}` : score;
    } else if (state.isDraw || state.status === 'DRAW' || noMoves) {
      heading.textContent = 'Draw';
      sub.textContent = noMoves
        ? 'No legal moves left.'
        : resultReason === 'draw'
          ? `Agreed draw · ${score}`
          : score;
    } else {
      heading.textContent = 'Game over';
      sub.textContent = `Kingdoms ${kingdomScore('white')}–${kingdomScore('black')}`;
    }
    const actions = document.createElement('div');
    actions.className = 'game-over-actions';
    const rematch = document.createElement('button');
    rematch.hidden = online;
    rematch.type = 'button';
    rematch.className = 'menu-btn menu-btn-primary menu-btn-small';
    rematch.textContent = 'Rematch';
    rematch.addEventListener('click', () => {
      gameOverEl.hidden = true;
      options.onRematch?.();
    });
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'menu-btn menu-btn-small';
    menuBtn.textContent = 'Main menu';
    menuBtn.addEventListener('click', () => {
      gameOverEl.hidden = true;
      options.onMainMenu?.();
    });
    actions.append(rematch, menuBtn);
    card.append(heading, sub, actions);
    gameOverEl.append(card);
    gameOverEl.hidden = false;
    notifyGameOver();
  }

  function renderKingdomOwners(): void {
    for (const face of FACE_IDS) {
      const host = faceEl(face);
      if (!host) continue;
      const kingdom = state.kingdoms[face];
      const won = kingdom?.state === 'WON' && kingdom.winner !== null;
      const whiteWon = won && kingdom.winner === 'white';
      const blackWon = won && kingdom.winner === 'black';
      host.classList.toggle('is-won-white', whiteWon);
      host.classList.toggle('is-won-black', blackWon);
      for (const tag of host.querySelectorAll('.kingdom-owner-tag')) tag.remove();
      if (won && kingdom.winner) {
        const labelEl = host.querySelector('.face-label');
        if (labelEl) {
          const tag = document.createElement('span');
          tag.className = `kingdom-owner-tag ${kingdom.winner}`;
          tag.textContent = kingdom.winner === 'white' ? 'W' : 'B';
          labelEl.append(tag);
        }
      }
    }
  }

  function showWinToast(text: string): void {
    winToast.textContent = text;
    winToast.hidden = false;
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      winToast.hidden = true;
    }, 3200);
  }

  function renderTurn(): void {
    if (bot && state.activePlayer === bot.color) {
      turnBadge.textContent = botThinking ? 'Bot thinking…' : 'Bot to move';
      turnBadge.classList.add('is-bot');
    } else {
      turnBadge.textContent = `${state.activePlayer === 'white' ? 'White' : 'Black'} to move`;
      turnBadge.classList.remove('is-bot');
    }
  }

  function cancelBot(): void {
    if (botTimer !== undefined) {
      window.clearTimeout(botTimer);
      botTimer = undefined;
    }
    botThinking = false;
  }

  function scheduleBot(): void {
    cancelBot();
    if (isGameOver()) {
      renderTurn();
      return;
    }
    if (!bot || state.activePlayer !== bot.color) {
      renderTurn();
      return;
    }
    botThinking = true;
    renderTurn();
    botTimer = window.setTimeout(() => {
      botTimer = undefined;
      if (!bot) return;
      const move = chooseBotMove(state, config, bot.difficulty);
      botThinking = false;
      if (move) {
        applyAndRender(move);
      } else {
        renderTurn();
      }
    }, 650);
  }

  function showPromotionBar(move: Move): void {
    promotionBar.replaceChildren();
    const heading = document.createElement('div');
    heading.className = 'promotion-title';
    heading.textContent = 'Promotion — choose a piece';
    promotionBar.append(heading);
    const row = document.createElement('div');
    row.className = 'promotion-choices';
    for (const choice of PROMOTION_CHOICES) {
      const btn = document.createElement('button');
      btn.className = 'promotion-choice';
      btn.title = choice.label;
      const glyph = document.createElement('span');
      glyph.className = 'promotion-glyph';
      glyph.textContent = choice.glyph;
      const name = document.createElement('span');
      name.className = 'promotion-label';
      name.textContent = choice.label;
      btn.append(glyph, name);
      btn.addEventListener('click', () => {
        promotionBar.hidden = true;
        const promoted = { ...move, promotion: choice.type };
        if (online) {
          options.onMoveRequest?.(promoted);
          return;
        }
        applyAndRender(promoted);
      });
      row.append(btn);
    }
    promotionBar.append(row);
    promotionBar.hidden = false;
  }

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
      el.classList.remove('move-target', 'move-capture', 'is-selected', 'move-blocked');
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
      const cooldown = cooldownFor(state, piece.id);
      if (cooldown > 0) {
        span.classList.add('is-cooldown');
        span.title = `${cooldown} turn cycle${cooldown === 1 ? '' : 's'} cooldown`;
      }
      span.innerHTML = pieceIconSvg(piece.type);
      // Centred on the tile (the glyph is centred, so it reads centred from above).
      span.style.left = `${col * 12.5}%`;
      span.style.top = `${row * 12.5}%`;
      span.style.setProperty('--piece-tilt', `${jitter(piece.id, 1, 2.6).toFixed(2)}deg`);
      span.style.setProperty('--piece-scale', `${(1 + jitter(piece.id, 2, 0.05)).toFixed(3)}`);
      span.style.setProperty('--piece-dx', `${jitter(piece.id, 3, 2.2).toFixed(2)}%`);
      span.style.setProperty('--piece-dy', `${jitter(piece.id, 4, 2.2).toFixed(2)}%`);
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
    const boardTarget = config.knightEdgeUnlockBoardMoves;
    const pliesTarget = config.knightEdgeUnlockTotalPlies;
    for (const face of ['top', 'bottom'] as const) {
      const host = cube.querySelector<HTMLElement>(`.face[data-face="${face}"]`);
      if (!host) continue;
      if (cooldownRemainingFor(face) > 0) continue;
      const boardMoves = state.kingdoms[face]?.movesMade ?? 0;
      const unlocked = boardMoves >= boardTarget || plies >= pliesTarget;
      const badge = document.createElement('div');
      badge.className = `kingdom-unlock${unlocked ? ' is-unlocked' : ''}`;
      const icon = document.createElement('span');
      icon.className = 'kingdom-unlock-icon';
      icon.textContent = '♞';
      const count = document.createElement('span');
      count.className = 'kingdom-unlock-count';
      count.textContent = unlocked
        ? 'edge open'
        : `${Math.min(boardMoves, boardTarget)}/${boardTarget} · ${Math.min(plies, pliesTarget)}/${pliesTarget}`;
      badge.append(icon, count);
      const ownColor = face === 'top' ? 'Black' : 'White';
      const otherColor = face === 'top' ? 'White' : 'Black';
      badge.title = unlocked
        ? `${otherColor} Knights may now enter the edge ranks (1–2 / 7–8) here; ${ownColor} Knights enter freely`
        : `${otherColor} Knights may only enter the middle ranks (4–6) here until ${boardTarget} moves in this kingdom or ${pliesTarget} total moves; ${ownColor} Knights enter freely`;
      host.appendChild(badge);
    }
  }

  /** Longest remaining cooldown (turn cycles) among pieces from `face`. */
  function cooldownRemainingFor(face: FaceId): number {
    let remaining = 0;
    for (const piece of Object.values(state.board)) {
      if (piece.originKingdomId !== face) continue;
      const cycles = cooldownFor(state, piece.id);
      if (cycles > remaining) remaining = cycles;
    }
    return remaining;
  }

  /**
   * Countdown meter in the middle of a won kingdom until its pieces are active
   * again (post-win cooldown, counted in full turn cycles).
   */
  function renderKingdomCooldowns(): void {
    for (const el of cube.querySelectorAll('.kingdom-cooldown')) el.remove();
    const total = config.cooldownCycles;
    for (const face of FACE_IDS) {
      const remaining = cooldownRemainingFor(face);
      if (remaining <= 0) continue;
      const host = faceEl(face);
      if (!host) continue;
      const box = document.createElement('div');
      box.className = 'kingdom-cooldown';
      const label = document.createElement('div');
      label.className = 'kingdom-cooldown-label';
      label.textContent = 'Pieces on cooldown';
      const count = document.createElement('div');
      count.className = 'kingdom-cooldown-count';
      count.textContent = String(remaining);
      const meter = document.createElement('div');
      meter.className = 'kingdom-cooldown-meter';
      const fill = document.createElement('div');
      fill.className = 'kingdom-cooldown-fill';
      const ratio = total > 0 ? remaining / total : 1;
      fill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
      meter.append(fill);
      const sub = document.createElement('div');
      sub.className = 'kingdom-cooldown-sub';
      sub.textContent = `of ${total} turn cycles`;
      box.append(label, count, meter, sub);
      host.append(box);
    }
  }

  /**
   * Portal indicators on the Top/Bottom kingdoms: the edge squares through
   * which pieces can cross in. Black may only enter on its own rows (0-1),
   * White on its own rows (6-7); the middle rows of the side edges open after
   * the kingdom unlock. Rendered as a coloured rim around each face.
   */
  function renderPortals(): void {
    for (const el of cube.querySelectorAll('.portal-layer')) el.remove();
    const plies = pliesPlayed(state);
    for (const face of ['top', 'bottom'] as const) {
      const host = faceEl(face);
      if (!host) continue;
      const boardMoves = state.kingdoms[face]?.movesMade ?? 0;
      const unlocked =
        boardMoves >= config.knightEdgeUnlockBoardMoves || plies >= config.knightEdgeUnlockTotalPlies;
      const layer = document.createElement('div');
      layer.className = 'portal-layer';
      const edges: ReadonlyArray<{
        cls: string;
        belt: string;
        kind: 'row0' | 'row7' | 'col';
        rows: readonly number[];
      }> = [
        {
          cls: 'portal-edge portal-edge--top',
          belt: face === 'top' ? 'south' : 'north',
          kind: 'row0',
          rows: [0, 0, 0, 0, 0, 0, 0, 0],
        },
        {
          cls: 'portal-edge portal-edge--bottom',
          belt: face === 'top' ? 'north' : 'south',
          kind: 'row7',
          rows: [7, 7, 7, 7, 7, 7, 7, 7],
        },
        {
          cls: 'portal-edge portal-edge--left',
          belt: 'west',
          kind: 'col',
          rows: [0, 1, 2, 3, 4, 5, 6, 7],
        },
        {
          cls: 'portal-edge portal-edge--right',
          belt: 'east',
          kind: 'col',
          rows: [0, 1, 2, 3, 4, 5, 6, 7],
        },
      ];
      for (const edge of edges) {
        const edgeEl = document.createElement('div');
        edgeEl.className = edge.cls;
        edgeEl.title = `${face === 'top' ? 'Top' : 'Bottom'} kingdom · ${edge.belt} edge — ${
          unlocked ? 'all rows open' : 'own-side rows only until the unlock'
        }`;
        for (const row of edge.rows) {
          const seg = document.createElement('div');
          seg.className = 'portal-seg';
          if (row <= 1) seg.classList.add('portal-black');
          else if (row >= 6) seg.classList.add('portal-white');
          else seg.classList.add(unlocked ? 'portal-open' : 'portal-locked');
          edgeEl.append(seg);
        }
        const tag = (text: string, where: 'center' | 'start' | 'end'): HTMLElement => {
          const t = document.createElement('div');
          t.className = 'portal-tag';
          t.textContent = text;
          if (where !== 'center') t.classList.add(`portal-tag--${where}`);
          return t;
        };
        if (edge.kind === 'row0') edgeEl.append(tag('B', 'center'));
        else if (edge.kind === 'row7') edgeEl.append(tag('W', 'center'));
        else edgeEl.append(tag('B', 'start'), tag('W', 'end'));
        layer.append(edgeEl);
      }
      host.append(layer);
    }
  }

  function renderLastMove(): void {
    for (const el of cube.querySelectorAll('.last-from, .last-to')) {
      el.classList.remove('last-from', 'last-to');
    }
    if (!lastMove) return;
    squareEl(lastMove.from)?.classList.add('last-from');
    squareEl(lastMove.to)?.classList.add('last-to');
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
    // A selected Knight also flags the Top/Bottom entry squares the rule forbids.
    if (selected) {
      const piece = state.board[squareKey(selected)];
      if (piece?.type === 'knight') {
        for (const landing of knightCubeJumps(selected)) {
          if (landing.face !== 'top' && landing.face !== 'bottom') continue;
          if (canEnterTopBottom(state, piece, landing)) continue;
          squareEl(landing)?.classList.add('move-blocked');
        }
      }
    }
  }

  function appendLogEntry(record: Move, index: number): void {
    const item = document.createElement('li');
    const side = index % 2 === 0 ? 'white' : 'black';
    const moveNumber = Math.floor(index / 2) + 1;
    const suffix = side === 'white' ? '.' : '…';
    const glyph = record.pieceType !== undefined ? FILLED[record.pieceType] : '';
    const lead = `${moveNumber}${suffix}`;
    item.textContent = glyph ? `${lead} ${glyph} ${describeMove(record)}` : `${lead} ${describeMove(record)}`;
    list.appendChild(item);
  }

  function rebuildLog(): void {
    list.replaceChildren();
    state.moveHistory.forEach((record, index) => appendLogEntry(record, index));
  }

  /**
   * Index of the snapshot to restore. In bot games this is the most recent
   * position where the human is to move, so one click rewinds both the bot's
   * reply and the human's move. In hot-seat it rewinds a single ply.
   */
  function undoSnapshotIndex(): number {
    if (undoStack.length === 0) return -1;
    if (!bot) return undoStack.length - 1;
    const human = bot.color === 'white' ? 'black' : 'white';
    for (let i = undoStack.length - 1; i >= 0; i -= 1) {
      const candidate = undoStack[i];
      if (candidate && candidate.activePlayer === human) return i;
    }
    return -1;
  }

  function renderUndo(): void {
    undoBtn.disabled = undoSnapshotIndex() < 0;
  }

  function undo(): void {
    cancelBot();
    const index = undoSnapshotIndex();
    if (index < 0) {
      showWinToast('Nothing to undo');
      renderUndo();
      return;
    }
    const snapshot = undoStack[index];
    if (!snapshot) {
      renderUndo();
      return;
    }
    state = snapshot;
    resultReason = null;
    gameOverNotified = false;
    undoStack.length = index;
    selected = null;
    legalMoves = [];
    lastMove = state.moveHistory[state.moveHistory.length - 1] ?? null;
    promotionBar.hidden = true;
    gameOverEl.hidden = true;
    rebuildLog();
    renderPieces();
    renderKingdomOwners();
    renderLastMove();
    renderUnlockCounters();
    renderKingdomCooldowns();
    renderPortals();
    highlight();
    renderTurn();
    renderGameOver(false);
    renderUndo();
  }

  function applyAndRender(move: Move): void {
    const movingPiece = state.board[squareKey(move.from)];
    if (!movingPiece) return;
    const capturedPiece = state.board[squareKey(move.to)];
    resultReason = null;
    gameOverNotified = false;
    undoStack.push(state);
    state = applyMove(state, move, config).state;
    selected = null;
    legalMoves = [];
    lastMove = move;
    renderPieces();
    renderLastMove();
    renderUnlockCounters();
    renderKingdomCooldowns();
    renderPortals();
    highlight();
    const index = state.moveHistory.length - 1;
    const record = state.moveHistory[index];
    if (record) appendLogEntry(record, index);
    renderUndo();
    options.onMove?.(move);
    if (capturedPiece?.type === 'king') {
      showWinToast('♚ King captured — that kingdom is won!');
    }
    renderKingdomOwners();
    notifyStateChange();
    // Game over from the win pipeline, or from a side having no legal moves.
    // In rule-test mode the overlay is reserved for real match wins (a sparse
    // demo position that leaves the opponent with no moves is not a real draw).
    if (isGameOver()) {
      if (!testMode || state.status === 'WON') renderGameOver(false);
      cancelBot();
      return;
    }
    if (!hasLegalMoves(state, config)) {
      if (!testMode) {
        showWinToast('No legal moves — game over (draw).');
        renderGameOver(true);
      }
      cancelBot();
      return;
    }
    renderGameOver(false);
    scheduleBot();
  }

  let lastEmptyTap: { key: string; at: number } | null = null;

  function onTap(square: Square): void {
    if (isGameOver()) return;
    const tapKey = squareKey(square);
    const tappedPiece = state.board[tapKey];
    if (!tappedPiece) {
      const now = performance.now();
      if (lastEmptyTap && lastEmptyTap.key === tapKey && now - lastEmptyTap.at < 380) {
        lastEmptyTap = null;
        options.onEmptyDoubleTap?.(square);
        const el = squareEl(square);
        if (el) {
          el.classList.add('is-lock-pulse');
          window.setTimeout(() => el.classList.remove('is-lock-pulse'), 620);
        }
        return;
      }
      lastEmptyTap = { key: tapKey, at: now };
    } else {
      lastEmptyTap = null;
    }
    if (bot && state.activePlayer === bot.color) return;
    if (online && localColor !== null && state.activePlayer !== localColor) return;
    const move = legalMoves.find((m) => sameSquare(m.to, square));
    if (move) {
      if (move.promotion !== undefined) {
        showPromotionBar(move);
        return;
      }
      if (online) {
        selected = null;
        legalMoves = [];
        highlight();
        options.onMoveRequest?.(move);
        return;
      }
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
  renderKingdomOwners();
  renderUnlockCounters();
  highlight();
  renderTurn();
  renderGameOver(false);
  renderUndo();
  renderActions();
  renderPortals();
  scheduleBot();

  return {
    element,
    onTap,
    getState: () => state,
    loadState: (next: GameState) => {
      closeInGameMenu();
      cancelBot();
      state = next;
      selected = null;
      legalMoves = [];
      undoStack.length = 0;
      resultReason = null;
      gameOverNotified = false;
      lastMove = null;
      gameOverEl.hidden = true;
      rebuildLog();
      renderPieces();
      renderKingdomOwners();
      renderLastMove();
      renderUnlockCounters();
      renderKingdomCooldowns();
      renderPortals();
      highlight();
      renderUndo();
      renderActions();
      scheduleBot();
      notifyStateChange();
    },
    playMove: (move: Move) => applyAndRender(move),
    setMode: (mode: { bot: { color: PlayerColor; difficulty: BotDifficulty } | null }) => {
      closeInGameMenu();
      cancelBot();
      bot = mode.bot;
      testMode = false;
      undoStack.length = 0;
      resultReason = null;
      gameOverNotified = false;
      renderTurn();
      renderUndo();
      renderActions();
      scheduleBot();
      notifyStateChange();
    },
    toggleInGameMenu,
    closeInGameMenu,
    setOnlineMode,
    applyRemoteState,
    showDrawOffer,
    hideDrawOffer,
    setTestMode: (enabled: boolean) => {
      testMode = enabled;
    },
    setConfig: (next: GameConfig) => {
      config = next;
      renderUnlockCounters();
      renderKingdomCooldowns();
      renderPortals();
    renderKingdomCooldowns();
    },
    dispose: () => {
      cancelBot();
      /* no listeners outside this module */
    },
  };
}
