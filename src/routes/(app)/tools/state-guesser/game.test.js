import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_SETTINGS,
  addRun,
  aggregateStats,
  bestTimes,
  buildQueue,
  createRunRecord,
  matchesState,
  sanitizeSettings,
  skipState,
  startGame,
  submitGuess,
  summarize,
  viewBoxForStates,
} from './game.js';

const seeded = () => 0.5;

describe('buildQueue', () => {
  it('includes all 50 states by default', () => {
    assert.equal(buildQueue(DEFAULT_SETTINGS, [], seeded).length, 50);
  });

  it('applies region and exclusion filters', () => {
    const queue = buildQueue(
      { ...DEFAULT_SETTINGS, regions: ['Northeast'], excluded: ['NY'] },
      [],
      seeded
    );
    assert.equal(queue.length, 8);
    assert.ok(!queue.includes('NY'));
    assert.ok(queue.includes('RI'));
  });

  it('puts missed states first and sorts alphabetically on request', () => {
    const missed = buildQueue(
      { ...DEFAULT_SETTINGS, order: 'missed' },
      ['WY', 'AL'],
      seeded
    );
    assert.deepEqual([...missed.slice(0, 2)].sort(), ['AL', 'WY']);
    const alpha = buildQueue({ ...DEFAULT_SETTINGS, order: 'alphabetical' });
    assert.deepEqual(alpha.slice(0, 3), ['AL', 'AK', 'AZ']);
  });
});

describe('matchesState', () => {
  it('tolerates case, punctuation, a single typo, and postal codes', () => {
    assert.ok(matchesState('  new   york ', 'NY'));
    assert.ok(matchesState('Missisippi', 'MS'));
    assert.ok(matchesState('tx', 'TX'));
  });

  it('does not confuse similar states', () => {
    assert.ok(!matchesState('Kansas', 'AR'));
    assert.ok(!matchesState('Arkansas', 'KS'));
    assert.ok(!matchesState('Virginia', 'WV'));
    assert.ok(!matchesState('North Dakota', 'SD'));
  });
});

describe('game flow', () => {
  it('allows unlimited attempts by default', () => {
    let game = startGame(['OH', 'UT'], 0);
    for (let i = 0; i < 10; i++) {
      const step = submitGuess(game, false);
      assert.equal(step.outcome, 'wrong');
      game = step.game;
    }
    game = submitGuess(game, true).game;
    assert.equal(game.results.OH.attempts, 11);
    assert.equal(game.index, 1);
  });

  it('reveals the answer once max attempts are used', () => {
    let game = startGame(['OH', 'UT'], 2);
    game = submitGuess(game, false).game;
    const step = submitGuess(game, false);
    assert.equal(step.outcome, 'revealed');
    assert.equal(step.game.results.OH.result, 'missed');
  });

  it('summarizes skips and first-try answers', () => {
    let game = startGame(['OH', 'UT', 'IA'], 0);
    game = submitGuess(game, true).game;
    game = skipState(game);
    game = submitGuess(submitGuess(game, false).game, true).game;
    assert.ok(game.done);
    const summary = summarize(game);
    assert.equal(summary.correct, 2);
    assert.equal(summary.firstTry, 1);
    assert.deepEqual(summary.missedIds, ['UT']);
  });
});

describe('history', () => {
  /** @param {import('./game.js').Settings} settings @param {string[]} ids @param {number} durationMs */
  const finish = (settings, ids, durationMs) => {
    let game = startGame(ids, 0);
    for (let i = 0; i < ids.length; i++) game = submitGuess(game, true).game;
    return createRunRecord(game, settings, durationMs);
  };

  it('tracks best times only for perfect finished runs', () => {
    const runs = [
      finish(DEFAULT_SETTINGS, ['OH', 'UT'], 9000),
      finish(DEFAULT_SETTINGS, ['OH', 'UT'], 7000),
    ];
    const partial = createRunRecord(
      skipState(startGame(['OH', 'UT'], 0)),
      DEFAULT_SETTINGS,
      1000
    );
    const history = [partial, ...runs].reduce(
      (h, run) => addRun(h, run),
      /** @type {import('./game.js').RunRecord[]} */ ([])
    );
    assert.deepEqual(
      bestTimes(history).map((b) => b.durationMs),
      [7000]
    );
    assert.equal(aggregateStats(history).perState.OH.seen, 3);
  });
});

describe('settings and map helpers', () => {
  it('falls back to defaults for invalid saved settings', () => {
    const settings = sanitizeSettings({
      mode: 'bogus',
      maxAttempts: 7,
      regions: ['West', 'Mars'],
    });
    assert.equal(settings.mode, 'click');
    assert.equal(settings.maxAttempts, 0);
    assert.deepEqual(settings.regions, ['West']);
  });

  it('keeps zoom boxes within the map', () => {
    const box = viewBoxForStates(['RI']);
    assert.ok(box.w < 975 && box.x >= 0 && box.x + box.w <= 975);
    assert.ok(box.y >= 0 && box.y + box.h <= 610);
  });
});
