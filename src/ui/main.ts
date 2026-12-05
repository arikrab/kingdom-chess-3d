import { FACE_IDS } from '../engine';
import { App as CapacitorApp } from '@capacitor/app';
import type { FaceId, PlayerColor } from '../engine';
import { createCubeControls } from './cube/CubeControls';
import type { CubeControls } from './cube/CubeControls';
import { createCubeScene } from './cube/CubeScene';
import { createDemoGame } from './game/demo';
import { createGameController } from './game/GameController';
import type { GameController } from './game/GameController';
import { TEST_SCENARIOS } from './game/testScenarios';
import { createMenu } from './menu';
import { buildConfig, loadSettings, saveSettings } from './settings';
import { loadPreferences } from './preferences';
import { applyUiOffsets } from './arrange';
import { hasSavedGame, isNativeApp, loadSavedGame, saveGame } from './game/save';
import { StatusBar, Style } from '@capacitor/status-bar';
import { initAds, maybeShowInterstitialAfterGame } from './native/ads';
import type { MenuHandle } from './menu';
import { createOnlineClient } from './online/onlineClient';
import type { OnlineClient } from './online/onlineClient';
import { createOnlineLobby } from './online/lobby';
import type { OnlineLobby } from './online/lobby';
import type { GameClockPayload, MatchFoundPayload, MoveInput, PromotionChoice } from '../shared/protocol';
import './cube/cube.css';
import './game/game.css';
import './menu.css';
import './online/online.css';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

const scene = createCubeScene();
app.appendChild(scene.scene);

const initialSettings = loadSettings();
const initialPreferences = loadPreferences();
const config = buildConfig(initialSettings);
let controls: CubeControls | undefined;
let gameRef: GameController | undefined;
/** Bot colour in a solo game; null for hot-seat/demo. */
let botColor: PlayerColor | null = null;
let menu: MenuHandle | undefined;
let onlineClient: OnlineClient | null = null;
let onlineLobby: OnlineLobby | null = null;
let onlineColor: PlayerColor | null = null;
let onlineGameId: string | null = null;
let onlineStarted = false;
let onlineOpponentName = 'Opponent';

// Live clocks while an online game runs.
const onlineBar = document.createElement('div');
onlineBar.className = 'online-bar';
onlineBar.hidden = true;
const youClockEl = document.createElement('span');
youClockEl.className = 'online-clock';
const clockSepEl = document.createElement('span');
clockSepEl.className = 'online-sep';
clockSepEl.textContent = '·';
const themClockEl = document.createElement('span');
themClockEl.className = 'online-clock';
onlineBar.append(youClockEl, clockSepEl, themClockEl);
document.body.append(onlineBar);

const game = createGameController({
  cube: scene.cube,
  // Lock rule off for the demo so cross-board moves are immediately visible.
  config,
  state: createDemoGame(),
  onMove: (move) => {
    controls?.highlightPlane(move.to.face);
    // Auto-focus (toggle in the HUD): animate to the board just played.
    controls?.followMove(move.to.face);
  },
  onRematch: () => { gameRef?.setTestMode(false); gameRef?.loadState(createDemoGame()); },
  onMainMenu: () => {
    if (onlineGameId) finishOnlineSession();
    menu?.show();
  },
  // Online: moves/resign/draw go to the server; the server owns the board.
  onMoveRequest: (move) => {
    const client = getOnline();
    if (!client || !onlineGameId) return;
    const input: MoveInput = {
      from: move.from,
      to: move.to,
      ...(move.promotion !== undefined ? { promotion: move.promotion as PromotionChoice } : {}),
    };
    client.move(onlineGameId, input);
  },
  onResign: () => {
    const client = getOnline();
    if (client && onlineGameId) client.resign(onlineGameId);
  },
  onDrawOffer: () => {
    const client = getOnline();
    if (client && onlineGameId) client.offerDraw(onlineGameId);
  },
  onDrawAccept: () => {
    const client = getOnline();
    if (client && onlineGameId) client.acceptDraw(onlineGameId);
  },
  onDrawDecline: () => {
    const client = getOnline();
    if (client && onlineGameId) client.declineDraw(onlineGameId);
  },
  // Double-tap an empty square to lock/focus that kingdom.
  onEmptyDoubleTap: (square) => controls?.focusSquare(square),
  // Ads are a no-op in the browser build (see src/ui/native/ads.ts).
  onGameOver: () => {
    void maybeShowInterstitialAfterGame();
  },
  // Persist the running game so a reload (or the future app) can resume it.
  onStateChange: (state, bot, testMode) => {
    botColor = bot ? bot.color : null;
    // Online games are not resumable locally; don't overwrite the save.
    if (testMode || onlineGameId) return;
    void saveGame(state, bot);
  },
});
gameRef = game;
app.appendChild(game.element);

controls = createCubeControls({
  cube: scene.cube,
  scene: scene.scene,
  onSquareTap: (square) => game.onTap(square),
  onOpenOptions: () => menu?.showOptions(),
  // Auto-focus keeps the human's perspective and skips the bot's turn.
  getActivePlayer: () => game.getState().activePlayer,
  // Auto-focus treats the online opponent like the bot's side.
  getBotColor: () =>
    onlineColor ? (onlineColor === 'white' ? 'black' : 'white') : botColor,
  onMenu: () => game.toggleInGameMenu(),
});
app.appendChild(controls.hud);

menu = createMenu({
  game,
  config,
  snapTo: (face) => controls?.snapTo(face),
  resetView: () => controls?.resetView(),
  setFlip: (flip) => controls?.setFlip(flip),
  newGame: () => game.loadState(createDemoGame()),
  initialSettings,
  applySettings: (next) => {
    saveSettings(next);
    game.setConfig(buildConfig(next));
  },
  initialPreferences,
  applyPreferences: (next) => {
    controls?.applyPreferences(next);
  },
  onPlayOnline: () => {
    menu?.hide();
    getLobby()?.show();
  },
  hasSavedGame: () => hasSavedGame(),
  onContinue: () => {
    void (async () => {
      const saved = await loadSavedGame();
      if (!saved) return;
      game.setTestMode(false);
      game.setMode({ bot: saved.bot });
      game.loadState(saved.state);
      menu?.hide();
    })();
  },
});
app.appendChild(menu.element);

// ---------------------------------------------------------------------------
// Online play (guest auth + matchmaking + server-authoritative board)
// ---------------------------------------------------------------------------

function getOnline(): OnlineClient | null {
  return onlineClient;
}

function getLobby(): OnlineLobby | null {
  return onlineLobby;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function updateClockBar(clock: GameClockPayload): void {
  if (!onlineColor) return;
  const mine = onlineColor === 'white' ? clock.whiteMs : clock.blackMs;
  const theirs = onlineColor === 'white' ? clock.blackMs : clock.whiteMs;
  youClockEl.textContent = `You ${formatClock(mine)}`;
  themClockEl.textContent = `${onlineOpponentName} ${formatClock(theirs)}`;
  const active = game.getState().activePlayer;
  youClockEl.classList.toggle('is-active', active === onlineColor);
  themClockEl.classList.toggle('is-active', active !== onlineColor);
  youClockEl.classList.toggle('is-low', mine < 30_000);
  themClockEl.classList.toggle('is-low', theirs < 30_000);
}

function finishOnlineSession(): void {
  onlineClient?.dispose();
  onlineClient = null;
  onlineGameId = null;
  onlineColor = null;
  onlineStarted = false;
  onlineBar.hidden = true;
  game.hideDrawOffer();
  game.setOnlineMode({ online: false, color: null });
}

function startOnlineMatch(match: MatchFoundPayload): void {
  onlineGameId = match.gameId;
  onlineColor = match.color;
  onlineOpponentName = match.opponent.username;
  onlineStarted = false;
  onlineBar.hidden = false;
  youClockEl.textContent = 'You —:—';
  themClockEl.textContent = `${onlineOpponentName} —:—`;
  menu?.hide();
  getLobby()?.hide();
  game.setTestMode(false);
  game.setOnlineMode({ online: true, color: match.color });
  game.setMode({ bot: null });
}

function ensureOnlineClient(serverUrl: string): OnlineClient {
  if (onlineClient) return onlineClient;
  onlineClient = createOnlineClient({
    serverUrl,
    onQueue: (status) => {
      const lobby = getLobby();
      if (!lobby) return;
      if (status.searching) {
        lobby.setSearching(true);
        lobby.setStatus(`Searching for an opponent… (Elo ±${status.band})`);
      } else {
        lobby.setSearching(false);
        lobby.setStatus('Search cancelled');
      }
    },
    onMatch: (match) => startOnlineMatch(match),
    onState: (state, lastMove) => {
      if (!onlineGameId) return;
      if (!onlineStarted) {
        onlineStarted = true;
        game.loadState(state);
      } else {
        game.applyRemoteState(state);
      }
      if (lastMove) {
        controls?.highlightPlane(lastMove.to.face);
        controls?.followMove(lastMove.to.face);
      }
    },
    onClock: (clock) => updateClockBar(clock),
    onGameOver: (over, state) => {
      if (!onlineGameId) return;
      if (state) game.applyRemoteState(state, over.reason);
      game.hideDrawOffer();
      onlineBar.hidden = true;
    },
    onDrawOffer: () => game.showDrawOffer(onlineOpponentName),
    onDrawDecline: () => game.hideDrawOffer(),
    onError: (message) => {
      const lobby = getLobby();
      if (lobby?.isOpen()) lobby.setStatus(message, 'error');
      else console.warn('[online]', message);
    },
  });
  return onlineClient;
}

const defaultServerUrl = (() => {
  try {
    const stored = window.localStorage.getItem('kingdoms.serverUrl');
    if (stored) return stored;
  } catch {
    /* storage unavailable */
  }
  return isNativeApp()
    ? 'http://192.168.1.213:3000'
    : `http://${window.location.hostname}:3000`;
})();

onlineLobby = createOnlineLobby({
  defaultServerUrl,
  onFind: (timeControl, serverUrl) => {
    const lobby = getLobby();
    lobby?.setSearching(true);
    lobby?.setStatus('Connecting…');
    const client = ensureOnlineClient(serverUrl);
    client
      .connect()
      .then(() => {
        getLobby()?.setStatus('Searching for an opponent…');
        client.queueJoin(timeControl);
      })
      .catch((error: unknown) => {
        getLobby()?.setSearching(false);
        getLobby()?.setStatus(
          error instanceof Error ? error.message : 'Could not connect',
          'error',
        );
      });
  },
  onCancel: () => {
    getOnline()?.queueLeave();
  },
  onClose: () => {
    getLobby()?.hide();
    if (!onlineGameId) {
      getOnline()?.dispose();
      onlineClient = null;
    }
    menu?.show();
  },
});
app.appendChild(onlineLobby.element);

function isFaceId(value: string | null): value is FaceId {
  return value !== null && (FACE_IDS as readonly string[]).includes(value);
}

applyUiOffsets();

// Ads: consent + SDK on native only (no-op in the browser build).
void initAds();

// Native shell extras (no-op in the browser build).
if (isNativeApp()) {
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: '#060a14' }).catch(() => undefined);
}

// QA helpers: `?face=east` snaps the cube to a face on load; `?menu=0` skips the
// start menu so the board can be captured directly.
const params = new URLSearchParams(window.location.search);
const faceParam = params.get('face');
if (isFaceId(faceParam)) {
  controls.snapTo(faceParam);
}
// QA/debug hook used by the automated UI checks.
(window as unknown as { kingdoms?: unknown }).kingdoms = { game, controls, scenarios: TEST_SCENARIOS };

const skipMenu = faceParam !== null || params.get('menu') === '0';
if (skipMenu) {
  menu.hide();
} else {
  menu.show();
}

// Android hardware back (and Escape on desktop) toggles the in-game menu
// instead of leaving the app; from the start menu it exits the app.
function handleBack(): void {
  if (getLobby()?.isOpen()) {
    getLobby()?.hide();
    return;
  }
  if (menu?.isOpen()) {
    if (isNativeApp()) void CapacitorApp.exitApp();
    return;
  }
  gameRef?.toggleInGameMenu();
}

if (isNativeApp()) {
  void CapacitorApp.addListener('backButton', () => handleBack());
}
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  handleBack();
});
