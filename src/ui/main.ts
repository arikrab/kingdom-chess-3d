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
import './cube/cube.css';
import './game/game.css';
import './menu.css';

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
  onMainMenu: () => menu?.show(),
  // Double-tap an empty square to lock/focus that kingdom.
  onEmptyDoubleTap: (square) => controls?.focusSquare(square),
  // Ads are a no-op in the browser build (see src/ui/native/ads.ts).
  onGameOver: () => {
    void maybeShowInterstitialAfterGame();
  },
  // Persist the running game so a reload (or the future app) can resume it.
  onStateChange: (state, bot, testMode) => {
    botColor = bot ? bot.color : null;
    if (testMode) return;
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
  getBotColor: () => botColor,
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
