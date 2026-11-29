/**
 * UI-facing alias for the standard starting position. The layout itself lives in
 * the pure engine (`src/engine/game/setup.ts`) so the self-play harness and the
 * UI share one definition.
 */
export { createStandardSetup as createDemoGame } from '../../engine';
