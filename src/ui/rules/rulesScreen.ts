import type { PieceType } from '../../engine';
import { pieceIconSvg } from '../game/pieceIcons';
import './rules.css';

export interface RulesScreenOptions {
  onBack: () => void;
  onSettings: () => void;
}

const PIECE_NAMES: ReadonlyArray<{ type: PieceType; name: string; text: string }> = [
  { type: 'pawn', name: 'Pawn', text: 'One step forward (two from its start rank); captures diagonally — including wrap captures across a seam; never enters Top/Bottom.' },
  { type: 'rook', name: 'Rook', text: 'Slides orthogonally and keeps sliding across seams — around the whole belt.' },
  { type: 'knight', name: 'Knight', text: 'Standard L-jump, including across the seam. Into Top/Bottom only on middle rows 3–5 until the unlock.' },
  { type: 'bishop', name: 'Bishop', text: 'Slides diagonally and keeps its square colour while wrapping around the belt.' },
  { type: 'queen', name: 'Queen', text: 'Rook + bishop in one piece — the most mobile piece on the cube.' },
  { type: 'king', name: 'King', text: 'One step in any direction, across seams too. No check/checkmate — if it is captured, its home kingdom is lost.' },
];

interface BoardOptions {
  readonly tints?: Readonly<Record<number, string>>;
  readonly pieces?: ReadonlyArray<{
    row: number;
    col: number;
    type: PieceType;
    color: 'white' | 'black';
    className?: string;
  }>;
  readonly extraClass?: string;
}

function board(options: BoardOptions = {}): string {
  let cells = '';
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const tone = (row + col) % 2 === 0 ? 'light' : 'dark';
      const tint = options.tints?.[row];
      cells += `<div class="rules-sq ${tone}${tint ? ` ${tint}` : ''}"></div>`;
    }
  }
  const pieces = (options.pieces ?? [])
    .map(
      (piece) =>
        `<div class="rules-piece ${piece.color}${piece.className ? ` ${piece.className}` : ''}" style="left:${piece.col * 12.5}%;top:${piece.row * 12.5}%">${pieceIconSvg(piece.type)}</div>`,
    )
    .join('');
  return `<div class="rules-board ${options.extraClass ?? ''}">${cells}${pieces}</div>`;
}

function figure(stage: string, caption: string, demo = false): string {
  return `<figure class="rules-figure">
    <div class="rules-stage">${stage}</div>
    <figcaption>${demo ? '<span class="rules-demo">▶ live demo</span> ' : ''}${caption}</figcaption>
  </figure>`;
}

function section(title: string, body: string): string {
  return `<section class="rules-section"><h2>${title}</h2>${body}</section>`;
}

const FIGURE_NET = figure(
  `<div class="rules-net">
    <div class="rules-net-row rules-net-center">${board()}<span class="rules-tag">Top kingdom</span></div>
    <div class="rules-net-row rules-net-belt">
      <div class="rules-net-cell">${board()}<span class="rules-tag">North</span></div>
      <div class="rules-net-cell">${board()}<span class="rules-tag">East</span></div>
      <div class="rules-net-cell">${board()}<span class="rules-tag">South</span></div>
      <div class="rules-net-cell">${board()}<span class="rules-tag">West</span></div>
    </div>
    <div class="rules-net-row rules-net-center">${board()}<span class="rules-tag">Bottom kingdom</span></div>
  </div>`,
  'Six 8×8 kingdoms on a cube. The four side kingdoms form the belt and wrap: North → East → South → West → North.',
);

const FIGURE_WRAP = figure(
  `<div class="rules-wrap-stage">
    ${board({
      pieces: [{ row: 3, col: 7, type: 'rook', color: 'white', className: 'wrap-piece' }],
    })}
    <span class="rules-edge-mark">leaving the right edge…</span>
  </div>`,
  'A piece sliding off one edge continues onto the next kingdom — same row, new face. The rook can circle the belt forever.',
  true,
);

const FIGURE_PORTALS = figure(
  `<div class="rules-portal-stage">
    <div class="rules-portal-legend"><span class="rules-swatch rules-swatch-black"></span>Black enters on rows 0–1</div>
    <div class="rules-portal-board">
      ${board({
        tints: {
          0: 'tint-black',
          1: 'tint-black',
          2: 'tint-locked',
          3: 'tint-locked',
          4: 'tint-locked',
          5: 'tint-locked',
          6: 'tint-white',
          7: 'tint-white',
        },
        pieces: [{ row: 0, col: 4, type: 'pawn', color: 'black', className: 'portal-piece' }],
      })}
      <span class="rules-lock">🔒 middle rows</span>
    </div>
    <div class="rules-portal-legend"><span class="rules-swatch rules-swatch-white"></span>White enters on rows 6–7</div>
  </div>`,
  'Both colours may enter either Top or Bottom, but only on their own starting rows until that kingdom unlocks (14 moves in it, or 80 total plies). Pawns never enter.',
  true,
);

const FIGURE_KNIGHT = figure(
  `<div class="rules-knight-stage">
    ${board({
      tints: { 3: 'tint-gold', 4: 'tint-gold', 5: 'tint-gold' },
      pieces: [{ row: 4, col: 2, type: 'knight', color: 'white', className: 'knight-piece' }],
    })}
    <span class="rules-lock rules-knight-lock">rows 3–5 only</span>
  </div>`,
  'Knight exception: before the unlock a knight may only land on the middle rows 3–5 (of either side). After the unlock the edge rows open too.',
  true,
);

const FIGURE_KING_CAPTURE = figure(
  `<div class="rules-capture-stage">
    ${board({
      pieces: [
        { row: 3, col: 3, type: 'queen', color: 'white' },
        { row: 3, col: 5, type: 'king', color: 'black' },
      ],
    })}
    <div class="rules-capture-arrow">→</div>
    <div class="rules-won-card"><span class="rules-won-flag">⚑</span><strong>Kingdom WON</strong><span>+1 for White</span></div>
  </div>`,
  'Capturing the enemy King that is homed on a kingdom wins that kingdom’s point — no matter where on the cube the capture happens. A King whose kingdom is already won becomes a free-roaming “battle piece”.',
);

const FIGURE_COOLDOWN = figure(
  `<div class="rules-cooldown-card">
    <div class="rules-cooldown-title">Pieces on cooldown</div>
    <div class="rules-cooldown-pips">${[1, 2, 3, 4, 5]
      .map((n) => `<span class="rules-pip" style="animation-delay:${(5 - n) * 0.4}s"></span>`)
      .join('')}</div>
    <div class="rules-cooldown-sub">5 turn cycles — then they move again</div>
  </div>`,
  'After a kingdom is won, pieces that started there are frozen for 5 turn cycles (10 plies) and can still be captured. Pawns/Kings visiting another board are exempt.',
  true,
);

const FIGURE_SCORE = figure(
  `<div class="rules-score-stage">
    <div class="rules-score">${[1, 2, 3, 4, 5, 6]
      .map((n) => `<span class="rules-kingdom${n <= 4 ? ' is-won' : ''}">${n <= 4 ? '⚑' : '·'}</span>`)
      .join('')}</div>
    <div class="rules-score-label">4 of 6 kingdoms wins the match</div>
    <div class="rules-tiebreak">
      <div><strong>3–3 tie-break</strong> (chosen in Rules &amp; settings)</div>
      <div class="rules-tiebreak-modes">
        <span>Draw</span><span>Sudden death — first King</span><span>Sudden death — all Kings</span>
      </div>
    </div>
  </div>`,
  'First to four kingdoms wins. At 3–3 the tie-break mode applies; a side with zero Kings loses immediately. No legal moves on your turn = draw.',
);

const COMPARISON = `
  <table class="rules-table">
    <thead><tr><th>Regular chess</th><th>Kingdoms</th></tr></thead>
    <tbody>
      <tr><td>8×8 board</td><td>Six 8×8 kingdoms on a cube (belt + Top/Bottom)</td></tr>
      <tr><td>One King per side</td><td>Twelve Kings — every kingdom hosts one of each colour</td></tr>
      <tr><td>Check / checkmate</td><td>No check or checkmate — capture the King to win its kingdom</td></tr>
      <tr><td>King capture ends the game</td><td>King capture wins a kingdom point; first to 4 of 6 wins</td></tr>
      <tr><td>Stalemate can be a draw</td><td>No legal moves on your turn = draw</td></tr>
      <tr><td>Board edges stop pieces</td><td>Belt edges wrap; Top/Bottom have entry/exit rules</td></tr>
      <tr><td>Pieces never freeze</td><td>Won kingdoms’ pieces cool down for 5 turn cycles</td></tr>
      <tr><td>No 3–3 tie-break</td><td>3–3 has a chosen tie-break (draw / sudden death)</td></tr>
    </tbody>
  </table>`;

const MOVEMENT_GRID = `<div class="rules-pieces">${PIECE_NAMES.map(
  (piece) => `<div class="rules-piece-card">
    <div class="rules-piece-icon ${piece.type}">${pieceIconSvg(piece.type)}</div>
    <div><strong>${piece.name}</strong><p>${piece.text}</p></div>
  </div>`,
).join('')}</div>`;

export function createRulesScreen(options: RulesScreenOptions): HTMLElement {
  const root = document.createElement('div');
  root.className = 'menu-screen menu-rules';
  root.innerHTML = `
    <div class="menu-tests-head">
      <button type="button" class="menu-back" data-rule-back>← Back</button>
      <div class="menu-tests-title">How to play</div>
    </div>
    <div class="menu-rules-body">
      ${section('The six kingdoms', `${FIGURE_NET}<p>Each face is a full 8×8 board. The four side faces form <strong>the belt</strong>, a ring that wraps horizontally; moving off one side continues on the next face. Top and Bottom are full kingdoms too, connected to the belt through their edges.</p><p>Every kingdom starts with <strong>both colours</strong> — a standard army and one King each, 12 Kings total. A King defends the kingdom it starts on (<em>home kingdom</em>) wherever it later travels. One turn = one move anywhere on the cube; a turn cycle is White + Black.</p>`)}
      ${section('Basic movement', `${MOVEMENT_GRID}${FIGURE_WRAP}<p>Everything from chess is here: <strong>castling</strong> (unmoved King + Rook, clear path, King not in/through check), <strong>en passant</strong>, and a <strong>promotion chooser</strong> (Queen / Rook / Bishop / Knight). The only difference is geometry — seams and faces.</p>`)}
      ${section('What is different from chess', `${COMPARISON}<p>Diagonals that would cross a cube <strong>corner</strong> are blocked by default (configurable). The <strong>Lock Rule</strong> (optional) requires at least one move inside a kingdom before crossing into or out of it.</p>`)}
      ${section('Entering Top and Bottom kingdoms', `${FIGURE_PORTALS}<p>Both colours may enter <strong>either</strong> Top or Bottom. Until a kingdom unlocks, you may only land on your own starting rows: <strong>Black rows 0–1</strong> (ranks 8–7), <strong>White rows 6–7</strong> (ranks 2–1). <strong>Unlock</strong> after 14 moves made in that kingdom <em>or</em> 80 total plies — then any row opens. Exits mirror this: before the unlock a piece leaving Top/Bottom may only step onto its own rows of the belt.</p><p><strong>Pawns never enter</strong> Top/Bottom. <strong>Knights</strong> have their own rule (below).</p>`)}
      ${section('Knight entry exception', `${FIGURE_KNIGHT}<p>Until the same unlock, knights may only enter Top/Bottom on the <strong>middle rows 3–5</strong> — on either side, so an early knight cannot drop straight onto an edge rank. After the unlock the edge rows open too.</p><p><strong>Backward-capture lock:</strong> until both colours have at least one piece on Top/Bottom, a piece standing there may not capture “backwards” out onto the belt (non-capturing exits are fine).</p>`)}
      ${section('Capturing Kings & winning kingdoms', `${FIGURE_KING_CAPTURE}`)}
      ${section('Post-win cooldown', `${FIGURE_COOLDOWN}<p>Cooldown is counted in full turn cycles and shown on the won kingdom’s board. Cooled pieces cannot move, but they <strong>can still be captured</strong>.</p>`)}
      ${section('Winning the match & tie-breaks', `${FIGURE_SCORE}`)}
      ${section('Controls you will use', `<div class="rules-controls">
          <div><strong>↶ Undo</strong><p>Bot games rewind your move and the bot’s reply; hot-seat rewinds one ply.</p></div>
          <div><strong>½ Draw</strong><p>Two-player games only — both players agree.</p></div>
          <div><strong>⚑ Resign</strong><p>Always available; the opponent takes the win.</p></div>
          <div><strong>⚙ Rules &amp; settings</strong><p>Tie-break mode, cooldown length, entry thresholds, Lock Rule.</p></div>
        </div><button type="button" class="menu-btn menu-btn-small" data-rule-settings>⚙ Open Rules &amp; settings</button>`)}
      ${section('Tips', `<ul class="rules-tips">
          <li>Win the belt first — it is where the armies meet, and its pieces can reach every side kingdom.</li>
          <li>Count the cooldown: a freshly won kingdom is a soft target for 5 turn cycles.</li>
          <li>Beware the portal: a knight or queen entering Top/Bottom on the middle rows can reach your King’s home rows fast.</li>
          <li>When you are 3–3, know your tie-break mode before it happens.</li>
          <li>Your King is a kingdom point, not a battle unit: keep it on its home rows until it is needed.</li>
        </ul>`)}
      <p class="menu-hint">Desktop extras: rebind keys, resize indicators and rearrange buttons in <strong>Options &amp; keys</strong> (⚙ in the top-right during a game).</p>
    </div>
    <div class="menu-options-foot"><button type="button" class="menu-btn menu-btn-primary menu-btn-small" data-rule-back>Back to menu</button></div>
  `;
  for (const button of root.querySelectorAll<HTMLElement>('[data-rule-back]')) {
    button.addEventListener('click', () => options.onBack());
  }
  const settingsButton = root.querySelector<HTMLElement>('[data-rule-settings]');
  settingsButton?.addEventListener('click', () => options.onSettings());
  return root;
}
