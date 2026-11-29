import { describe, expect, it } from 'vitest';
import type { BotDifficulty } from './bot';
import { runSelfPlay } from './selfplay';
import { createStandardSetup } from '../game/setup';

// The engine tsconfig has no DOM/Node globals (`lib: ES2022`, `types: []`); the
// test reporter still needs one JSON report per difficulty for `npm run selfplay`.
declare const console: { log: (message: string) => void };

/** Deterministic seeds: each difficulty replays exactly the same game every run. */
const SEEDS: Record<BotDifficulty, number> = {
  easy: 11,
  medium: 22,
  hard: 33,
  extreme: 44,
};

/** Ply caps keep the whole suite fast while still exercising every difficulty. */
const MAX_PLIES: Record<BotDifficulty, number> = {
  easy: 60,
  medium: 50,
  hard: 40,
  extreme: 40,
};

const DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard', 'extreme'];

describe('self-play rule conformance', () => {
  for (const difficulty of DIFFICULTIES) {
    const maxPlies = MAX_PLIES[difficulty];
    // `extreme` does 2-ply scoring with legal-move checks per candidate, so it
    // gets a larger per-test budget; the others stay far below it.
    const timeoutMs = difficulty === 'extreme' ? 120_000 : 30_000;

    it(
      `plays a deterministic ${difficulty} game on the standard setup with zero violations`,
      () => {
        const report = runSelfPlay({
          difficulty,
          seed: SEEDS[difficulty],
          maxPlies,
          setup: createStandardSetup(),
        });

        // `npm run selfplay` output is the deliverable: one JSON report per line.
        console.log(JSON.stringify(report));

        expect(report.violations).toEqual([]);
        expect(report.difficulty).toBe(difficulty);
        expect(report.seed).toBe(SEEDS[difficulty]);

        // 20+ plies on the 192-piece standard position, except when a difficulty
        // is capped below that (extreme) — then maxPlies - 2 is the floor.
        expect(report.plies).toBeGreaterThanOrEqual(Math.min(20, Math.max(0, maxPlies - 2)));

        if (report.stopReason === 'max-plies') {
          expect(report.plies).toBe(maxPlies);
        } else if (report.stopReason === 'game-over') {
          expect(['WON', 'DRAW']).toContain(report.status);
        }
      },
      timeoutMs,
    );
  }

  it('replays the same game for a fixed seed (deterministic RNG)', () => {
    const options = {
      difficulty: 'medium' as const,
      seed: 1234,
      maxPlies: 8,
      setup: createStandardSetup(),
    };
    const first = runSelfPlay(options);
    const second = runSelfPlay(options);
    expect(second).toEqual(first);
    expect(first.violations).toEqual([]);
  });
});
