import type { PieceType } from '../../engine';

/**
 * Original Kingdoms piece art — hand-drawn SVG silhouettes (no system-font
 * glyphs, no third-party assets). Every piece shares the same base/stem style
 * and a 100×100 viewBox; the CSS `currentColor` + drop shadows separate White
 * from Black, so the same icon serves both colours.
 */

const PAWN = `
  <circle cx="50" cy="27" r="12"/>
  <path d="M40 43 Q50 37 60 43 L64 64 L36 64 Z"/>
  <rect x="33" y="62" width="34" height="8" rx="3"/>
  <rect x="27" y="79" width="46" height="13" rx="6"/>
`;

const ROOK = `
  <path d="M26 16 h12 v10 h6 v-10 h12 v10 h6 v-10 h12 v20 H26 Z"/>
  <path d="M33 36 L67 36 L62 72 L38 72 Z"/>
  <rect x="26" y="77" width="48" height="14" rx="5"/>
`;

const BISHOP = `
  <circle cx="50" cy="14" r="5.5"/>
  <path d="M50 20 C42 26 36 36 36 48 L40 54 H60 L64 48 C64 36 58 26 50 20 Z"/>
  <rect x="36" y="53" width="28" height="8" rx="3"/>
  <path d="M42 61 L58 61 L63 79 L37 79 Z"/>
  <rect x="28" y="81" width="44" height="11" rx="5"/>
`;

const QUEEN = `
  <path d="M26 40 L30 20 L35 36 L40 16 L45 36 L50 14 L55 36 L60 16 L65 36 L70 20 L74 40 Z"/>
  <rect x="26" y="38" width="48" height="9" rx="3"/>
  <path d="M34 47 L66 47 L60 73 L40 73 Z"/>
  <rect x="27" y="77" width="46" height="14" rx="6"/>
`;

const KING = `
  <path d="M46 8 h8 v8 h8 v8 h-8 v8 h-8 v-8 h-8 v-8 h8 Z"/>
  <rect x="30" y="34" width="40" height="12" rx="6"/>
  <path d="M35 46 L65 46 L59 73 L41 73 Z"/>
  <rect x="27" y="77" width="46" height="14" rx="6"/>
`;

const KNIGHT = `
  <path d="M46 46 L62 46 L66 74 L40 74 Z"/>
  <path d="M44 22 C36 26 28 36 23 48 L27 57 C33 60 40 55 42 49 L50 40 C54 34 52 26 44 22 Z"/>
  <path d="M45 21 L51 12 L55 23 Z"/>
`;

const ICONS: Record<PieceType, string> = {
  pawn: PAWN,
  rook: ROOK,
  bishop: BISHOP,
  queen: QUEEN,
  king: KING,
  knight: KNIGHT,
};

/** Inline SVG for a piece type (safe: built from constants only). */
export function pieceIconSvg(type: PieceType): string {
  return `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">${ICONS[type]}</svg>`;
}
