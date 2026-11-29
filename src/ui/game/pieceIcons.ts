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
  <path fill-rule="evenodd" d="M1.00 79.35L4.04 81.11L6.28 80.47L7.57 81.43L9.81 80.15L10.13 81.11L10.45 80.47L11.73 80.79L12.69 80.15L13.33 81.11L15.57 80.79L17.17 81.43L17.81 80.79L18.13 81.43L18.77 80.47L22.94 81.11L27.74 79.83L28.70 80.79L29.98 78.87L30.30 79.51L31.26 78.87L30.46 80.95L29.34 80.79L28.22 82.87L26.30 91.20L27.42 92.00L28.38 91.04L31.58 91.68L32.39 90.88L31.10 89.28L31.10 84.79L32.07 81.91L41.83 72.14L43.59 74.55L38.79 79.99L38.79 82.23L39.91 83.03L39.75 81.91L40.55 82.07L40.39 81.27L41.19 80.79L41.03 82.23L41.99 83.19L40.71 83.51L41.03 84.79L40.39 85.43L40.87 85.92L42.15 85.27L43.75 88.80L45.04 88.16L46.64 89.12L48.40 87.36L47.76 86.72L48.56 86.88L50.32 85.43L48.40 83.83L48.88 83.35L54.00 83.03L56.25 81.43L58.97 80.95L58.17 79.83L46.80 79.03L53.84 71.34L54.00 69.26L67.45 69.26L79.62 65.42L80.91 67.02L82.51 67.02L84.75 65.42L87.31 65.74L89.23 67.02L89.23 65.42L89.87 66.38L91.15 66.38L92.27 68.14L90.51 67.98L90.19 67.34L88.91 68.30L87.63 67.98L87.79 69.42L87.15 69.74L88.43 71.34L87.79 71.98L92.75 76.31L92.75 74.39L94.68 75.03L94.84 76.47L96.28 77.59L99.00 68.78L98.68 67.50L96.12 61.74L94.36 59.97L89.87 59.65L86.51 59.81L87.79 56.93L87.79 55.01L85.23 50.85L85.23 49.57L87.31 43.96L91.47 49.73L92.43 49.73L92.75 48.76L93.56 49.25L93.88 51.81L93.08 52.29L92.75 51.01L91.95 51.81L92.43 52.61L94.68 53.89L97.40 52.13L97.72 46.68L96.76 43.16L97.40 38.04L95.48 32.59L95.00 31.79L94.04 33.07L93.40 31.47L92.11 32.11L89.87 30.83L80.58 31.47L75.78 30.51L74.50 30.83L74.50 31.47L69.38 32.43L67.45 34.99L64.89 35.31L65.69 36.11L63.13 38.04L64.41 38.04L60.89 40.92L61.21 42.20L59.93 43.48L60.41 44.92L61.21 44.44L61.05 45.56L64.25 44.28L65.05 44.76L63.13 46.36L62.81 47.96L63.61 47.80L64.25 49.08L65.53 48.44L65.69 49.57L63.61 51.01L56.25 52.61L46.32 52.61L43.75 53.57L38.95 57.09L31.58 54.85L22.62 54.85L21.98 55.49L21.98 54.85L18.77 53.89L17.33 55.01L19.09 55.49L19.09 56.13L15.57 55.49L15.73 56.61L16.85 56.45L17.17 57.09L13.65 57.73L14.13 58.21L11.73 60.61L9.65 61.09L10.93 61.74L10.93 63.02L9.49 63.18L9.65 64.30L8.69 65.26L9.65 67.50L9.65 70.06L8.69 71.34L10.13 70.54L10.77 71.50L11.41 70.54L13.01 71.50L13.81 72.62L14.13 75.83L15.25 74.71L15.57 76.31L16.53 75.35L17.33 75.83L17.01 76.79L17.49 77.27L18.13 76.31L18.93 77.75L3.08 78.23L1.16 78.55ZM80.75 89.28L68.74 88.80L65.53 87.20L53.68 85.27L52.24 85.75L52.24 87.04L53.20 86.72L58.17 89.44L61.37 89.44L61.69 88.80L62.01 89.44L66.81 89.44L68.42 90.40L74.50 90.40Z"/>
`;

const ICONS: Record<PieceType, string> = {
  pawn: PAWN,
  rook: ROOK,
  bishop: BISHOP,
  queen: QUEEN,
  king: KING,
  knight: KNIGHT,
};

/** Raw inner markup for a piece icon (for embedding inside other SVGs). */
export function pieceIconBody(type: PieceType): string {
  return ICONS[type];
}

/** Inline SVG for a piece type (safe: built from constants only). */
export function pieceIconSvg(type: PieceType): string {
  return `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">${ICONS[type]}</svg>`;
}
