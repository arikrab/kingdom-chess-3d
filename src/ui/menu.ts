import { generateMoves } from '../engine';
import type { BotDifficulty, FaceId, GameConfig } from '../engine';
import type { GameController } from './game/GameController';
import { TEST_SCENARIOS } from './game/testScenarios';
import type { TestScenario } from './game/testScenarios';
import { buildConfig, sanitizeSettings } from './settings';
import type { GameSettings } from './settings';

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
  const twoPlayerBtn = el('button', 'menu-btn menu-btn-primary', '👥  2 Players (local)');
  const botBtn = el('button', 'menu-btn', '🤖  Play vs Bot');
  const testBtn = el('button', 'menu-btn', '🧪  Test the rules');
  const settingsBtn = el('button', 'menu-btn', '⚙  Rules & settings');
  const multiBtn = el('button', 'menu-btn', '🌐  Multiplayer (soon)');
  multiBtn.disabled = true;
  actions.append(twoPlayerBtn, botBtn, testBtn, settingsBtn, multiBtn);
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

  root.append(start, tests, bots, colors, settingsScreen);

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

    settingsBody.append(
      lock.row,
      tie.row,
      cooldown.row,
      cooldownApplies.row,
      boardMoves.row,
      totalPlies.row,
      sameSide.row,
      backward.row,
    );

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
      showStart();
    };
  }

  function showStart(): void {
    stopTimer();
    panel.hidden = true;
    start.hidden = false;
    tests.hidden = true;
    bots.hidden = true;
    colors.hidden = true;
    root.hidden = false;
    settingsScreen.hidden = true;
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
  }

  function showColors(difficulty: BotDifficulty): void {
    stopTimer();
    pendingDifficulty = difficulty;
    panel.hidden = true;
    start.hidden = true;
    tests.hidden = true;
    bots.hidden = true;
    settingsScreen.hidden = true;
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

  return { element: root, show: showStart, hide };
}
