import { FACE_IDS, generateMoves } from '../engine';
import type { BotDifficulty, FaceId, GameConfig } from '../engine';
import type { GameController } from './game/GameController';
import { TEST_SCENARIOS } from './game/testScenarios';
import type { TestScenario } from './game/testScenarios';
import { buildConfig, sanitizeSettings } from './settings';
import type { GameSettings } from './settings';
import {
  ACTION_LABELS,
  CORNER_ACTIONS,
  DEFAULT_CORNER_POSITIONS,
  DEFAULT_PREFERENCES,
  comboFromEvent,
  describeCombo,
  loadPreferences,
  savePreferences,
  supportsOptionsUi,
} from './preferences';
import type { Preferences } from './preferences';
import { isArranging, resetUiOffsets, setArrangeMode } from './arrange';
import { createRulesScreen } from './rules/rulesScreen';
import { isAdsAvailable, showAdPrivacyOptions } from './native/ads';

const STEP_MS = 1500;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface MenuHandle {
  readonly element: HTMLElement;
  show(): void;
  hide(): void;
  /** Open the Options screen (key bindings, indicator sizes, button order). */
  showOptions(): void;
  /** True while the start/pause menu is showing. */
  isOpen(): boolean;
}

/**
 * Start menu + in-app rule test runner.
 *
 * Start screen: play the game or open the rule tests. Each test loads a small
 * position, shows a description of what is being checked, and auto-plays one
 * scripted move every 1.5 seconds with a Stop button.
 */
export function createMenu(options: {
  game: GameController;
  config: GameConfig;
  snapTo: (face: FaceId) => void;
  resetView: () => void;
  setFlip: (flip: boolean) => void;
  newGame: () => void;
  initialSettings: GameSettings;
  applySettings: (settings: GameSettings) => void;
  initialPreferences: Preferences;
  applyPreferences: (preferences: Preferences) => void;
  /** Save/resume: does a running game exist, and how to restore it. */
  hasSavedGame: () => Promise<boolean>;
  onContinue: () => void;
  /** Open the online lobby. */
  onPlayOnline: () => void;
}): MenuHandle {
  const { game, config, snapTo, resetView, setFlip, newGame } = options;
  let activeConfig: GameConfig = config;
  let currentSettings: GameSettings = { ...options.initialSettings };

  const root = el('div', 'menu');
  root.hidden = true;

  // Start screen
  const start = el('div', 'menu-screen menu-start');
  start.append(
    el('div', 'menu-brand', 'KINGDOMS'),
    el('div', 'menu-sub', 'Cube Chess · 6 kingdoms · 2 players'),
  );
  const actions = el('div', 'menu-actions');
  const continueBtn = el('button', 'menu-btn menu-btn-primary', '▶  Continue game');
  const twoPlayerBtn = el('button', 'menu-btn', '👥  2 Players (local)');
  const botBtn = el('button', 'menu-btn', '🤖  Play vs Bot');
  const testBtn = el('button', 'menu-btn', '🧪  Test the rules');
  const rulesBtn = el('button', 'menu-btn', '📖  How to play');
  const settingsBtn = el('button', 'menu-btn', '⚙  Rules & settings');
  const optionsBtn = el('button', 'menu-btn', '🎛  Options & keys');
  const multiBtn = el('button', 'menu-btn', '🌐  Play online');
  multiBtn.addEventListener('click', () => options.onPlayOnline());
  actions.append(continueBtn, twoPlayerBtn, botBtn, testBtn, rulesBtn, settingsBtn);
  if (supportsOptionsUi()) actions.append(optionsBtn);
  actions.append(multiBtn);
  start.append(
    actions,
    el('div', 'menu-hint', 'Hot-seat: both players share this computer. Rule tests auto-play one move every 1.5s — stop any time.'),
  );

  // Rule tests screen
  const tests = el('div', 'menu-screen menu-tests');
  const head = el('div', 'menu-tests-head');
  const back = el('button', 'menu-back', '← Back');
  const testsTitle = el('div', 'menu-tests-title', 'Rule tests');
  head.append(back, testsTitle);
  const list = el('div', 'menu-tests-list');
  for (const scenario of TEST_SCENARIOS) {
    const card = el('div', 'menu-card');
    const cardTitle = el('div', 'menu-card-title', scenario.title);
    const cardDesc = el('div', 'menu-card-desc', scenario.description);
    const run = el('button', 'menu-btn menu-btn-small', 'Run scenario');
    run.addEventListener('click', () => runScenario(scenario));
    card.append(cardTitle, cardDesc, run);
    list.append(card);
  }
  tests.append(head, list);

  // Bot difficulty screen
  const DIFFICULTIES: readonly { id: BotDifficulty; title: string; desc: string }[] = [
    { id: 'easy', title: 'Easy', desc: 'Plays a random legal move.' },
    { id: 'medium', title: 'Medium', desc: 'Takes the best immediate capture.' },
    { id: 'hard', title: 'Hard', desc: 'Material-aware and avoids hanging pieces.' },
    {
      id: 'extreme',
      title: 'Extremely Hard',
      desc: '2-ply search: material plus the opponent’s best reply.',
    },
  ];
  const bots = el('div', 'menu-screen menu-tests');
  const botsHead = el('div', 'menu-tests-head');
  const botsBack = el('button', 'menu-back', '← Back');
  const botsTitle = el('div', 'menu-tests-title', 'Bot difficulty');
  botsHead.append(botsBack, botsTitle);
  const botsList = el('div', 'menu-tests-list');
  for (const difficulty of DIFFICULTIES) {
    const card = el('div', 'menu-card');
    card.append(
      el('div', 'menu-card-title', difficulty.title),
      el('div', 'menu-card-desc', difficulty.desc),
    );
    const startBtn = el('button', 'menu-btn menu-btn-small', `Play vs ${difficulty.title}`);
    startBtn.addEventListener('click', () => showColors(difficulty.id));
    card.append(startBtn);
    botsList.append(card);
  }
  bots.append(botsHead, botsList);

  // Play-as colour screen
  const colors = el('div', 'menu-screen menu-tests');
  const colorsHead = el('div', 'menu-tests-head');
  const colorsBack = el('button', 'menu-back', '← Back');
  const colorsTitle = el('div', 'menu-tests-title', 'Play as');
  colorsHead.append(colorsBack, colorsTitle);
  const colorsList = el('div', 'menu-tests-list');
  let pendingDifficulty: BotDifficulty = 'easy';
  const COLOR_CHOICES: readonly { id: 'white' | 'black' | 'random'; title: string; desc: string }[] = [
    { id: 'white', title: 'White', desc: 'You move first; boards keep their normal orientation.' },
    {
      id: 'black',
      title: 'Black',
      desc: 'The bot moves first; using the plane switcher flips each board to your side.',
    },
    { id: 'random', title: 'Random', desc: 'Coin-flip which side you get.' },
  ];
  for (const choice of COLOR_CHOICES) {
    const card = el('div', 'menu-card');
    card.append(
      el('div', 'menu-card-title', choice.title),
      el('div', 'menu-card-desc', choice.desc),
    );
    const run = el('button', 'menu-btn menu-btn-small', `Play as ${choice.title}`);
    run.addEventListener('click', () => startBot(pendingDifficulty, choice.id));
    card.append(run);
    colorsList.append(card);
  }
  colors.append(colorsHead, colorsList);

  // Rules & settings screen
  const settingsScreen = el('div', 'menu-screen menu-settings');
  const settingsHead = el('div', 'menu-tests-head');
  const settingsBack = el('button', 'menu-back', '← Back');
  const settingsTitle = el('div', 'menu-tests-title', 'Rules & settings');
  settingsHead.append(settingsBack, settingsTitle);
  const settingsBody = el('div', 'menu-settings-body');
  const settingsNote = el(
    'div',
    'menu-hint',
    'Applies to the next game and is saved on this device. Defaults match the shipped rules.',
  );
  const settingsSave = el('button', 'menu-btn menu-btn-primary menu-btn-small', 'Save settings');
  settingsScreen.append(settingsHead, settingsBody, settingsNote, settingsSave);

  // Options screen (desktop only): key bindings, indicator sizes, button order.
  const optionsScreen = el('div', 'menu-screen menu-options');
  const optionsHead = el('div', 'menu-tests-head');
  const optionsBack = el('button', 'menu-back', '← Back');
  const optionsTitle = el('div', 'menu-tests-title', 'Options');
  optionsHead.append(optionsBack, optionsTitle);
  const optionsPreviewRow = el('label', 'menu-bind-row menu-preview-row');
  const optionsPreviewInput = document.createElement('input');
  optionsPreviewInput.type = 'checkbox';
  optionsPreviewInput.className = 'menu-checkbox';
  optionsPreviewRow.append(
    optionsPreviewInput,
    el('div', 'menu-bind-label', 'Preview — play with the cube'),
    el('span', 'menu-bind-key', 'no overlay'),
  );
  const optionsBody = el('div', 'menu-options-body');
  const optionsFoot = el('div', 'menu-options-foot');
  const optionsSave = el('button', 'menu-btn menu-btn-primary menu-btn-small', 'Save & apply');
  const optionsReset = el('button', 'menu-btn menu-btn-small', 'Reset to defaults');
  const optionsRules = el('button', 'menu-btn menu-btn-small', '📖 How to play');
  optionsFoot.append(optionsSave, optionsReset, optionsRules);
  const optionsNote = el(
    'div',
    'menu-hint',
    'Rebind keys (click Set, then press a key), resize the green indicators and reorder the plane buttons. Saved on this device. Desktop only — phones get a simplified UI later.',
  );
  optionsScreen.append(optionsHead, optionsPreviewRow, optionsBody, optionsNote, optionsFoot);

  const rulesScreen = createRulesScreen({ onBack: showStart, onSettings: showSettings });
  root.append(start, tests, bots, colors, settingsScreen, optionsScreen, rulesScreen);

  // Running-a-test panel (fixed at the bottom so the board stays visible)
  const panel = el('div', 'test-panel');
  panel.hidden = true;
  const panelHead = el('div', 'test-panel-head');
  const panelTitle = el('div', 'test-panel-title');
  const stopBtn = el('button', 'test-panel-stop', '■  Stop');
  panelHead.append(panelTitle, stopBtn);
  const panelDesc = el('div', 'test-panel-desc');
  const panelProgress = el('div', 'test-panel-progress');
  panel.append(panelHead, panelDesc, panelProgress);
  document.body.append(panel);

  let timer: number | undefined;
  let running: { scenario: TestScenario; index: number } | null = null;

  function stopTimer(): void {
    if (timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  }

  // ---- Options (desktop): key bindings, indicator sizes, plane-button order ----
  const clonePreferences = (prefs: Preferences): Preferences => ({
    bindings: { ...prefs.bindings },
    arrowScale: prefs.arrowScale,
    cornerScale: prefs.cornerScale,
    planeOrder: [...prefs.planeOrder],
    cornerLabels: prefs.cornerLabels,
    cornerLayout: prefs.cornerLayout,
    cornerPositions: Object.fromEntries(
      Object.entries(prefs.cornerPositions).map(([key, value]) => [key, { ...value }]),
    ),
    showEdgeArrows: prefs.showEdgeArrows,
    showDpad: prefs.showDpad,
    orientation: prefs.orientation,
    viewMode: prefs.viewMode,
    flipAsBlack: prefs.flipAsBlack,
    schemaVersion: prefs.schemaVersion,
  });
  let savedPreferences = clonePreferences(options.initialPreferences);
  let draftPreferences = clonePreferences(options.initialPreferences);
  let capturingAction: string | null = null;
  let captureHandler: ((event: KeyboardEvent) => void) | null = null;

  function applyDraft(): void {
    options.applyPreferences(clonePreferences(draftPreferences));
  }

  function stopCapture(): void {
    if (captureHandler) document.removeEventListener('keydown', captureHandler, true);
    captureHandler = null;
    capturingAction = null;
  }

  function startCapture(action: string): void {
    stopCapture();
    capturingAction = action;
    captureHandler = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        stopCapture();
        renderOptions();
        return;
      }
      const combo = comboFromEvent(event);
      if (combo === null) return;
      const previous = draftPreferences.bindings[action] ?? '';
      for (const [other, otherCombo] of Object.entries(draftPreferences.bindings)) {
        if (other !== action && otherCombo === combo) draftPreferences.bindings[other] = previous;
      }
      draftPreferences.bindings[action] = combo;
      stopCapture();
      applyDraft();
      renderOptions();
    };
    document.addEventListener('keydown', captureHandler, true);
    renderOptions();
  }

  function renderOptions(): void {
    optionsBody.replaceChildren();
    const section = (title: string): HTMLElement => el('div', 'menu-options-section', title);

    optionsBody.append(section('Key bindings'));
    const actions: string[] = [
      ...CORNER_ACTIONS,
      ...FACE_IDS.map((face) => `face:${face}`),
      'home',
    ];
    for (const action of actions) {
      const row = el('div', 'menu-bind-row');
      row.append(el('div', 'menu-bind-label', ACTION_LABELS[action] ?? action));
      const chip = el(
        'span',
        'menu-bind-key',
        capturingAction === action ? 'Press a key…' : describeCombo(draftPreferences.bindings[action] ?? ''),
      );
      if (capturingAction === action) chip.classList.add('is-capturing');
      const setBtn = el(
        'button',
        'menu-btn menu-btn-small',
        capturingAction === action ? 'Cancel' : 'Set',
      );
      setBtn.addEventListener('click', () => {
        if (capturingAction === action) {
          stopCapture();
          renderOptions();
        } else {
          startCapture(action);
        }
      });
      row.append(chip, setBtn);
      optionsBody.append(row);
    }

    optionsBody.append(section('Indicator sizes'));
    const sizeRow = (
      label: string,
      value: number,
      min: number,
      max: number,
      onChange: (value: number) => void,
    ): void => {
      const row = el('div', 'menu-bind-row');
      row.append(el('div', 'menu-bind-label', label));
      const wrap = el('div', 'menu-size');
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = '0.05';
      input.value = String(value);
      input.className = 'menu-range';
      const out = el('span', 'menu-bind-key', `${Math.round(value * 100)}%`);
      input.addEventListener('input', () => {
        onChange(Number(input.value));
        out.textContent = `${Math.round(Number(input.value) * 100)}%`;
        applyDraft();
      });
      wrap.append(input, out);
      row.append(wrap);
      optionsBody.append(row);
    };
    sizeRow('Green edge arrows', draftPreferences.arrowScale, 0.6, 1.6, (value) => {
      draftPreferences.arrowScale = value;
    });
    sizeRow('Corner view buttons', draftPreferences.cornerScale, 0.7, 1.5, (value) => {
      draftPreferences.cornerScale = value;
    });

    optionsBody.append(section('Corner view buttons'));
    const selectRow = (
      label: string,
      value: string,
      choices: ReadonlyArray<readonly [string, string]>,
      onChange: (value: string) => void,
    ): void => {
      const row = el('div', 'menu-bind-row');
      row.append(el('div', 'menu-bind-label', label));
      const select = document.createElement('select');
      select.className = 'menu-input menu-select';
      for (const [choiceValue, choiceText] of choices) {
        const option = document.createElement('option');
        option.value = choiceValue;
        option.textContent = choiceText;
        select.append(option);
      }
      select.value = value;
      select.addEventListener('change', () => {
        onChange(select.value);
        applyDraft();
      });
      row.append(select);
      optionsBody.append(row);
    };
    selectRow(
      'Labels',
      draftPreferences.cornerLabels,
      [
        ['short', 'Short (N·E·T)'],
        ['full', 'Full names (North + East + Top)'],
      ],
      (value) => {
        draftPreferences.cornerLabels = value === 'full' ? 'full' : 'short';
      },
    );
    selectRow(
      'Placement',
      draftPreferences.cornerLayout,
      [
        ['cube', 'Fixed to the cube'],
        ['free', 'Free — drag to arrange'],
      ],
      (value) => {
        draftPreferences.cornerLayout = value === 'free' ? 'free' : 'cube';
      },
    );
    const resetRow = el('div', 'menu-bind-row');
    resetRow.append(el('div', 'menu-bind-label', 'Free positions'));
    const resetPositions = el('button', 'menu-btn menu-btn-small', 'Reset positions');
    resetPositions.addEventListener('click', () => {
      draftPreferences.cornerPositions = Object.fromEntries(
        Object.entries(DEFAULT_CORNER_POSITIONS).map(([key, value]) => [key, { ...value }]),
      );
      applyDraft();
      renderOptions();
    });
    resetRow.append(resetPositions);
    optionsBody.append(resetRow);
    optionsBody.append(
      el(
        'div',
        'menu-hint',
        'In free mode, drag any corner-view button to move it — positions save automatically, and the buttons stop following the cube.',
      ),
    );

    optionsBody.append(section('Plane button order'));
    const movePlane = (from: number, to: number): void => {
      if (to < 0 || to >= draftPreferences.planeOrder.length) return;
      const order = draftPreferences.planeOrder;
      const a = order[from];
      const b = order[to];
      if (a === undefined || b === undefined) return;
      order[from] = b;
      order[to] = a;
      applyDraft();
      renderOptions();
    };
    draftPreferences.planeOrder.forEach((face, index) => {
      const row = el('div', 'menu-bind-row');
      row.append(
        el('div', 'menu-bind-label', `${index + 1}. ${face[0]?.toUpperCase() ?? ''}${face.slice(1)}`),
      );
      const up = el('button', 'menu-btn menu-btn-small', '↑');
      up.title = 'Move earlier';
      up.addEventListener('click', () => movePlane(index, index - 1));
      const down = el('button', 'menu-btn menu-btn-small', '↓');
      down.title = 'Move later';
      down.addEventListener('click', () => movePlane(index, index + 1));
      row.append(up, down);
      optionsBody.append(row);
    });

    optionsBody.append(section('Button layout'));
    const arrangeRow = el('label', 'menu-bind-row menu-preview-row');
    const arrangeInput = document.createElement('input');
    arrangeInput.type = 'checkbox';
    arrangeInput.className = 'menu-checkbox';
    arrangeInput.checked = isArranging();
    arrangeRow.append(
      arrangeInput,
      el(
        'div',
        'menu-bind-label',
        'Arrange buttons — drag any HUD button to move it (green arrows stay fixed)',
      ),
      el('span', 'menu-bind-key', 'drag'),
    );
    arrangeInput.addEventListener('change', () => {
      if (arrangeInput.checked) {
        setPreviewMode(true);
        setArrangeMode(true);
      } else {
        setArrangeMode(false);
      }
    });
    optionsBody.append(arrangeRow);

    const resetButtonsRow = el('div', 'menu-bind-row');
    resetButtonsRow.append(el('div', 'menu-bind-label', 'Button positions'));
    const resetButtons = el('button', 'menu-btn menu-btn-small', 'Reset button positions');
    resetButtons.addEventListener('click', () => resetUiOffsets());
    resetButtonsRow.append(resetButtons);
    optionsBody.append(resetButtonsRow);
  }

  function setPreviewMode(on: boolean): void {
    root.classList.toggle('is-preview', on);
    document.body.classList.toggle('options-preview', on);
    optionsPreviewInput.checked = on;
  }

  optionsPreviewInput.addEventListener('change', () => {
    setPreviewMode(optionsPreviewInput.checked);
  });

  function showRules(): void {
    stopTimer();
    stopCapture();
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = true;
    colors.hidden = true;
    settingsScreen.hidden = true;
    optionsScreen.hidden = true;
    rulesScreen.hidden = false;
    root.hidden = false;
    rulesScreen.querySelector('.menu-rules-body')?.scrollTo({ top: 0 });
  }

  function showOptions(): void {
    stopTimer();
    stopCapture();
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = true;
    colors.hidden = true;
    settingsScreen.hidden = true;
    optionsScreen.hidden = false;
    rulesScreen.hidden = true;
    root.hidden = false;
    setPreviewMode(false);
    setArrangeMode(false);
    // Pick up positions the player dragged into place while playing.
    savedPreferences = clonePreferences(loadPreferences());
    draftPreferences = clonePreferences(savedPreferences);
    renderOptions();
  }

  continueBtn.addEventListener('click', () => options.onContinue());
  optionsBtn.addEventListener('click', showOptions);
  optionsRules.addEventListener('click', showRules);
  rulesBtn.addEventListener('click', showRules);
  optionsBack.addEventListener('click', () => {
    stopCapture();
    setPreviewMode(false);
    setArrangeMode(false);
    draftPreferences = clonePreferences(savedPreferences);
    options.applyPreferences(clonePreferences(savedPreferences));
    showStart();
  });
  optionsSave.addEventListener('click', () => {
    stopCapture();
    setPreviewMode(false);
    setArrangeMode(false);
    savedPreferences = clonePreferences(draftPreferences);
    savePreferences(savedPreferences);
    options.applyPreferences(clonePreferences(savedPreferences));
    showStart();
  });
  optionsReset.addEventListener('click', () => {
    stopCapture();
    draftPreferences = clonePreferences(DEFAULT_PREFERENCES);
    applyDraft();
    renderOptions();
  });

    function renderSettingsForm(): void {
    settingsBody.replaceChildren();

    const checkboxRow = (labelText: string, value: boolean, hint: string) => {
      const row = el('div', 'menu-field');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'menu-checkbox';
      cb.checked = value;
      const control = el('div', 'menu-field-control');
      control.append(cb);
      row.append(el('div', 'menu-field-label', labelText), control, el('div', 'menu-field-hint', hint));
      return { row, cb };
    };
    const numberRow = (labelText: string, value: number, min: number, max: number, hint: string) => {
      const row = el('div', 'menu-field');
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'menu-input';
      input.min = String(min);
      input.max = String(max);
      input.value = String(value);
      const control = el('div', 'menu-field-control');
      control.append(input);
      row.append(el('div', 'menu-field-label', labelText), control, el('div', 'menu-field-hint', hint));
      return { row, input };
    };
    const selectRow = (
      labelText: string,
      value: string,
      choices: ReadonlyArray<readonly [string, string]>,
      hint: string,
    ) => {
      const row = el('div', 'menu-field');
      const select = document.createElement('select');
      select.className = 'menu-input menu-select';
      for (const [valueId, text] of choices) {
        const option = document.createElement('option');
        option.value = valueId;
        option.textContent = text;
        select.append(option);
      }
      select.value = value;
      const control = el('div', 'menu-field-control');
      control.append(select);
      row.append(el('div', 'menu-field-label', labelText), control, el('div', 'menu-field-hint', hint));
      return { row, select };
    };

    const lock = checkboxRow(
      'Lock Rule',
      currentSettings.lockRuleEnabled,
      'A kingdom must see at least one move before pieces may cross its border.',
    );
    const tie = selectRow(
      '3-3 tie-break',
      currentSettings.tieBreakerMode,
      [
        ['DRAW', 'Draw'],
        ['SUDDEN_DEATH_FIRST_KING', 'Sudden death — first King'],
        ['SUDDEN_DEATH_ALL_KINGS', 'Sudden death — all Kings'],
      ],
      'Only used when the kingdom score reaches 3-3.',
    );
    const cooldown = numberRow(
      'Cooldown cycles',
      currentSettings.cooldownCycles,
      0,
      20,
      'Full turn cycles a won kingdom’s pieces are frozen (default 5).',
    );
    const cooldownApplies = checkboxRow(
      'Apply post-win cooldown',
      currentSettings.cooldownAppliesToPieces,
      'Uncheck to disable the cooldown entirely.',
    );
    const boardMoves = numberRow(
      'Knight edge unlock — board moves',
      currentSettings.knightEdgeUnlockBoardMoves,
      0,
      100,
      'Moves in a Top/Bottom kingdom needed to unlock its edge ranks (default 14).',
    );
    const totalPlies = numberRow(
      'Knight edge unlock — total plies',
      currentSettings.knightEdgeUnlockTotalPlies,
      0,
      400,
      'Global ply count that also unlocks the edge ranks (default 80).',
    );
    const sameSide = checkboxRow(
      'Same-colour-side entry until unlock',
      currentSettings.sameSideEntryUntilUnlock,
      'Before the unlock, pieces enter/exit Top/Bottom only on their own starting side.',
    );
    const backward = checkboxRow(
      'Backward-capture lock',
      currentSettings.backwardCaptureLock,
      'No capturing out of Top/Bottom onto the belt until both colours are present.',
    );

    const showArrows = checkboxRow(
      'Board edge arrows',
      savedPreferences.showEdgeArrows,
      'Green arrows on the cube edges that jump to the neighbouring kingdom.',
    );
    const showTilt = checkboxRow(
      'Tilt buttons',
      savedPreferences.showDpad,
      'The arrow / rotate pad around the cube.',
    );
    const flipBlack = checkboxRow(
      'Flip board when playing Black',
      savedPreferences.flipAsBlack,
      'Turn off to always view the board from White’s side.',
    );
    const orientationRow = selectRow(
      'Screen orientation',
      savedPreferences.orientation,
      [
        ['auto', 'Auto-rotate with the device'],
        ['portrait', 'Lock portrait'],
        ['landscape', 'Lock landscape'],
      ],
      'Lock the app orientation (phones).',
    );

    settingsBody.append(
      lock.row,
      tie.row,
      cooldown.row,
      cooldownApplies.row,
      boardMoves.row,
      totalPlies.row,
      sameSide.row,
      backward.row,
      showArrows.row,
      showTilt.row,
      flipBlack.row,
      orientationRow.row,
    );

    if (isAdsAvailable()) {
      const adRow = el('div', 'menu-field');
      const adControl = el('div', 'menu-field-control');
      const adButton = el('button', 'menu-btn menu-btn-small', 'Privacy options');
      adButton.addEventListener('click', () => {
        void showAdPrivacyOptions();
      });
      adControl.append(adButton);
      adRow.append(
        el('div', 'menu-field-label', 'Ad privacy'),
        adControl,
        el('div', 'menu-field-hint', 'Review or change your ad-consent choices (GDPR).'),
      );
      settingsBody.append(adRow);
    }

    settingsSave.onclick = () => {
      const next = sanitizeSettings({
        lockRuleEnabled: lock.cb.checked,
        tieBreakerMode: tie.select.value,
        cooldownCycles: Number(cooldown.input.value),
        cooldownAppliesToPieces: cooldownApplies.cb.checked,
        knightEdgeUnlockBoardMoves: Number(boardMoves.input.value),
        knightEdgeUnlockTotalPlies: Number(totalPlies.input.value),
        sameSideEntryUntilUnlock: sameSide.cb.checked,
        backwardCaptureLock: backward.cb.checked,
      });
      currentSettings = next;
      activeConfig = buildConfig(next);
      options.applySettings(next);
      const nextPreferences = clonePreferences(savedPreferences);
      nextPreferences.showEdgeArrows = showArrows.cb.checked;
      nextPreferences.showDpad = showTilt.cb.checked;
      nextPreferences.flipAsBlack = flipBlack.cb.checked;
      const orientation = orientationRow.select.value;
      nextPreferences.orientation =
        orientation === 'portrait' || orientation === 'landscape' ? orientation : 'auto';
      savedPreferences = nextPreferences;
      draftPreferences = clonePreferences(nextPreferences);
      savePreferences(nextPreferences);
      options.applyPreferences(clonePreferences(nextPreferences));
      showStart();
    };
  }

  function showStart(): void {
    setPreviewMode(false);
    setArrangeMode(false);
    continueBtn.hidden = true;
    void options.hasSavedGame().then((hasSaved) => {
      continueBtn.hidden = !hasSaved;
    });
    stopTimer();
    panel.hidden = true;
    start.hidden = false;
    tests.hidden = true;
    bots.hidden = true;
    colors.hidden = true;
    root.hidden = false;
    settingsScreen.hidden = true;
    optionsScreen.hidden = true;
    rulesScreen.hidden = true;
  }

  function showTests(): void {
    stopTimer();
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = false;
    bots.hidden = true;
    colors.hidden = true;
    root.hidden = false;
    settingsScreen.hidden = true;
    optionsScreen.hidden = true;
    rulesScreen.hidden = true;
  }

  function showBots(): void {
    stopTimer();
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = false;
    colors.hidden = true;
    root.hidden = false;
    settingsScreen.hidden = true;
    optionsScreen.hidden = true;
    rulesScreen.hidden = true;
  }

  function showColors(difficulty: BotDifficulty): void {
    stopTimer();
    pendingDifficulty = difficulty;
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = true;
    settingsScreen.hidden = true;
    optionsScreen.hidden = true;
    rulesScreen.hidden = true;
    colors.hidden = false;
    root.hidden = false;
  }

  function showSettings(): void {
    stopTimer();
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = true;
    colors.hidden = true;
    settingsScreen.hidden = false;
    optionsScreen.hidden = true;
    rulesScreen.hidden = true;
    root.hidden = false;
    renderSettingsForm();
  }

  function startHotSeat(): void {
    stopTimer();
    running = null;
    panel.hidden = true;
    root.hidden = true;
    game.setTestMode(false);
    game.setMode({ bot: null });
    setFlip(false);
    newGame();
  }

  function startBot(
    difficulty: BotDifficulty,
    humanChoice: 'white' | 'black' | 'random',
  ): void {
    const human = humanChoice === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : humanChoice;
    const botColor = human === 'white' ? 'black' : 'white';
    stopTimer();
    running = null;
    panel.hidden = true;
    root.hidden = true;
    game.setTestMode(false);
    game.setMode({ bot: null });
    newGame();
    setFlip(human === 'black');
    game.setMode({ bot: { color: botColor, difficulty } });
  }

  function hide(): void {
    root.hidden = true;
  }

  function isOpen(): boolean {
    return !root.hidden;
  }

  function updateProgress(): void {
    if (!running) return;
    const total = running.scenario.steps.length;
    panelProgress.textContent = `Move ${Math.min(running.index, total)} / ${total}`;
  }

  function finish(message = '✅ Scenario complete'): void {
    stopTimer();
    panel.classList.add('is-done');
    panelProgress.textContent = message;
  }

  function step(): void {
    if (!running) return;
    const { scenario, index } = running;
    if (index >= scenario.steps.length) {
      finish();
      return;
    }
    const spec = scenario.steps[index];
    if (!spec) {
      finish();
      return;
    }
    const moves = generateMoves(game.getState(), spec.from, activeConfig);
    const move = moves.find(
      (m) => m.to.face === spec.to.face && m.to.row === spec.to.row && m.to.col === spec.to.col,
    );
    running.index += 1;
    if (move) {
      game.playMove(move);
      panel.classList.remove('is-done');
      updateProgress();
    } else {
      finish(`⚠️ Step ${running.index} was not legal — check the description`);
    }
  }

  function runScenario(scenario: TestScenario): void {
    stopTimer();
    game.setMode({ bot: null });
    game.setTestMode(true);
    root.hidden = true;
    panel.hidden = false;
    panel.classList.remove('is-done');
    panelTitle.textContent = scenario.title;
    panelDesc.textContent = scenario.description;
    game.loadState(scenario.state);
    if (scenario.snapFace) snapTo(scenario.snapFace);
    else resetView();
    running = { scenario, index: 0 };
    updateProgress();
    timer = window.setInterval(step, STEP_MS);
  }

  twoPlayerBtn.addEventListener('click', startHotSeat);
  botBtn.addEventListener('click', showBots);
  botsBack.addEventListener('click', showStart);
  colorsBack.addEventListener('click', showBots);
  settingsBtn.addEventListener('click', showSettings);
  settingsBack.addEventListener('click', showStart);
  testBtn.addEventListener('click', showTests);
  back.addEventListener('click', showStart);
  stopBtn.addEventListener('click', () => {
    stopTimer();
    running = null;
    panel.hidden = true;
    showTests();
  });

  return { element: root, show: showStart, hide, showOptions, isOpen };
}
