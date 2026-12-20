import STATES from '#lib/data/us-states.json' with { type: 'json' };

export const SETTINGS_KEY = 'state_guesser_settings';
export const HISTORY_KEY = 'state_guesser_history';
export const MAX_HISTORY = 100;

export const REGIONS = ['Northeast', 'Midwest', 'South', 'West'];

/** @typedef {'click' | 'type'} Mode */
/** @typedef {'off' | 'stopwatch' | 'countdown'} TimerMode */
/** @typedef {'random' | 'alphabetical' | 'region' | 'missed'} Order */

/**
 * @typedef {{
 *   mode: Mode,
 *   fillMap: boolean,
 *   showBorders: boolean,
 *   timer: TimerMode,
 *   countdownMinutes: number,
 *   maxAttempts: number,
 *   order: Order,
 *   regions: string[],
 *   excluded: string[],
 *   showInsets: boolean,
 *   hintRegion: boolean,
 *   hintFirstLetter: boolean,
 *   hintZoom: boolean
 * }} Settings
 */

/** @type {Settings} */
export const DEFAULT_SETTINGS = {
  mode: 'click',
  fillMap: true,
  showBorders: true,
  timer: 'off',
  countdownMinutes: 5,
  maxAttempts: 0, // 0 means unlimited
  order: 'random',
  regions: [...REGIONS],
  excluded: [],
  showInsets: true,
  hintRegion: true,
  hintFirstLetter: true,
  hintZoom: true,
};

export const INSET_IDS = ['AK', 'HI'];
export const states = STATES;
export const stateById = Object.fromEntries(STATES.map((s) => [s.id, s]));

/** @param {unknown} saved @returns {Settings} */
export function sanitizeSettings(saved) {
  /** @type {Record<string, any>} */
  const raw = saved && typeof saved === 'object' ? saved : {};
  /** @type {Record<string, any>} */
  const defaults = DEFAULT_SETTINGS;
  const pick = (/** @type {string} */ key, /** @type {any[]} */ allowed) =>
    allowed.includes(raw[key]) ? raw[key] : defaults[key];
  const bool = (/** @type {string} */ key) =>
    typeof raw[key] === 'boolean' ? raw[key] : defaults[key];
  const list = (/** @type {string} */ key, /** @type {string[]} */ allowed) =>
    Array.isArray(raw[key])
      ? raw[key].filter((/** @type {string} */ item) => allowed.includes(item))
      : defaults[key];
  const minutes = Number(raw.countdownMinutes);

  return {
    mode: pick('mode', ['click', 'type']),
    fillMap: bool('fillMap'),
    showBorders: bool('showBorders'),
    timer: pick('timer', ['off', 'stopwatch', 'countdown']),
    countdownMinutes:
      Number.isFinite(minutes) && minutes >= 1 && minutes <= 120
        ? Math.round(minutes)
        : DEFAULT_SETTINGS.countdownMinutes,
    maxAttempts: pick('maxAttempts', [0, 1, 2, 3]),
    order: pick('order', ['random', 'alphabetical', 'region', 'missed']),
    regions: list('regions', REGIONS),
    excluded: list(
      'excluded',
      STATES.map((s) => s.id)
    ),
    showInsets: bool('showInsets'),
    hintRegion: bool('hintRegion'),
    hintFirstLetter: bool('hintFirstLetter'),
    hintZoom: bool('hintZoom'),
  };
}

/** @param {Settings} settings */
export function activeStateIds(settings) {
  return STATES.filter(
    (s) =>
      settings.regions.includes(s.region) &&
      !settings.excluded.includes(s.id) &&
      (settings.showInsets || !INSET_IDS.includes(s.id))
  ).map((s) => s.id);
}

/**
 * @template T
 * @param {T[]} items
 * @param {() => number} rng
 */
export function shuffle(items, rng = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * @param {Settings} settings
 * @param {string[]} missedIds states missed most recently, used by "missed first"
 * @param {() => number} rng
 */
export function buildQueue(settings, missedIds = [], rng = Math.random) {
  const ids = activeStateIds(settings);
  switch (settings.order) {
    case 'alphabetical':
      return ids.sort((a, b) =>
        stateById[a].name.localeCompare(stateById[b].name)
      );
    case 'region':
      return REGIONS.flatMap((region) =>
        shuffle(
          ids.filter((id) => stateById[id].region === region),
          rng
        )
      );
    case 'missed': {
      const missed = new Set(missedIds);
      return [
        ...shuffle(
          ids.filter((id) => missed.has(id)),
          rng
        ),
        ...shuffle(
          ids.filter((id) => !missed.has(id)),
          rng
        ),
      ];
    }
    default:
      return shuffle(ids, rng);
  }
}

/** @param {string} value */
export function normalizeName(value) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} a
 * @param {string} b
 */
export function editDistance(a, b) {
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return previous[b.length];
}

/**
 * Accepts the exact name, the postal code, or a single-typo name of 5+
 * letters, so "Missisipi" is fine but "Kansas" never matches "Arkansas".
 * @param {string} input
 * @param {string} stateId
 */
export function matchesState(input, stateId) {
  const guess = normalizeName(input);
  if (!guess) return false;
  const state = stateById[stateId];
  const name = normalizeName(state.name);
  if (guess === name || guess === state.id.toLowerCase()) return true;
  return name.length >= 5 && editDistance(guess, name) <= 1;
}

/**
 * @typedef {{ attempts: number, result: 'correct' | 'missed' }} StateResult
 * @typedef {{
 *   queue: string[],
 *   index: number,
 *   attempts: number,
 *   results: Record<string, StateResult>,
 *   wrongGuesses: number,
 *   maxAttempts: number,
 *   done: boolean
 * }} GameState
 */

/**
 * @param {string[]} queue
 * @param {number} maxAttempts
 * @returns {GameState}
 */
export function startGame(queue, maxAttempts) {
  return {
    queue,
    index: 0,
    attempts: 0,
    results: {},
    wrongGuesses: 0,
    maxAttempts,
    done: queue.length === 0,
  };
}

/** @param {GameState} game */
export function currentTarget(game) {
  return game.done ? null : game.queue[game.index];
}

/**
 * @param {GameState} game
 * @param {StateResult} result
 * @returns {GameState}
 */
function advance(game, result) {
  const id = game.queue[game.index];
  const index = game.index + 1;
  return {
    ...game,
    index,
    attempts: 0,
    results: { ...game.results, [id]: result },
    done: index >= game.queue.length,
  };
}

/**
 * @param {GameState} game
 * @param {boolean} correct
 * @returns {{ game: GameState, outcome: 'correct' | 'wrong' | 'revealed' }}
 */
export function submitGuess(game, correct) {
  if (game.done) return { game, outcome: 'wrong' };
  const attempts = game.attempts + 1;
  if (correct) {
    return {
      game: advance({ ...game, attempts }, { attempts, result: 'correct' }),
      outcome: 'correct',
    };
  }
  const wrongGuesses = game.wrongGuesses + 1;
  if (game.maxAttempts > 0 && attempts >= game.maxAttempts) {
    return {
      game: advance(
        { ...game, attempts, wrongGuesses },
        { attempts, result: 'missed' }
      ),
      outcome: 'revealed',
    };
  }
  return { game: { ...game, attempts, wrongGuesses }, outcome: 'wrong' };
}

/** @param {GameState} game */
export function skipState(game) {
  if (game.done) return game;
  return advance(game, { attempts: game.attempts, result: 'missed' });
}

/** @param {GameState} game */
export function summarize(game) {
  const entries = Object.entries(game.results);
  const correct = entries.filter(([, r]) => r.result === 'correct');
  return {
    total: game.queue.length,
    answered: entries.length,
    correct: correct.length,
    firstTry: correct.filter(([, r]) => r.attempts === 1).length,
    wrongGuesses: game.wrongGuesses,
    missedIds: game.queue.filter(
      (id) => game.results[id]?.result !== 'correct'
    ),
  };
}

/**
 * @typedef {{
 *   id: string,
 *   date: string,
 *   mode: Mode,
 *   maxAttempts: number,
 *   timer: TimerMode,
 *   total: number,
 *   answered: number,
 *   correct: number,
 *   firstTry: number,
 *   wrongGuesses: number,
 *   durationMs: number,
 *   completed: boolean,
 *   results: Record<string, StateResult>
 * }} RunRecord
 */

/**
 * @param {GameState} game
 * @param {Settings} settings
 * @param {number} durationMs
 * @param {Date} now
 * @returns {RunRecord}
 */
export function createRunRecord(game, settings, durationMs, now = new Date()) {
  const summary = summarize(game);
  return {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    date: now.toISOString(),
    mode: settings.mode,
    maxAttempts: settings.maxAttempts,
    timer: settings.timer,
    total: summary.total,
    answered: summary.answered,
    correct: summary.correct,
    firstTry: summary.firstTry,
    wrongGuesses: summary.wrongGuesses,
    durationMs,
    completed: game.done,
    results: game.results,
  };
}

/**
 * @param {RunRecord[]} history
 * @param {RunRecord} run
 */
export function addRun(history, run) {
  return [run, ...history].slice(0, MAX_HISTORY);
}

/** @param {unknown} saved @returns {RunRecord[]} */
export function sanitizeHistory(saved) {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter(
      (run) =>
        run &&
        typeof run.id === 'string' &&
        typeof run.date === 'string' &&
        Number.isFinite(run.total) &&
        Number.isFinite(run.correct) &&
        Number.isFinite(run.durationMs) &&
        run.results &&
        typeof run.results === 'object'
    )
    .slice(0, MAX_HISTORY);
}

/**
 * Best times count only finished runs where every state was answered
 * correctly, grouped by mode and number of states.
 * @param {RunRecord[]} history
 */
export function bestTimes(history) {
  /** @type {Record<string, { mode: Mode, total: number, durationMs: number, date: string }>} */
  const best = {};
  for (const run of history) {
    if (!run.completed || run.correct !== run.total || run.durationMs <= 0) {
      continue;
    }
    const key = `${run.mode}:${run.total}`;
    if (!best[key] || run.durationMs < best[key].durationMs) {
      best[key] = {
        mode: run.mode,
        total: run.total,
        durationMs: run.durationMs,
        date: run.date,
      };
    }
  }
  return Object.values(best).sort(
    (a, b) => b.total - a.total || a.mode.localeCompare(b.mode)
  );
}

/** @param {RunRecord[]} history */
export function aggregateStats(history) {
  /** @type {Record<string, { seen: number, correct: number, firstTry: number, wrongGuesses: number }>} */
  const perState = {};
  let correct = 0;
  let total = 0;
  for (const run of history) {
    correct += run.correct;
    total += run.answered;
    for (const [id, result] of Object.entries(run.results)) {
      if (!stateById[id]) continue;
      const entry = (perState[id] ??= {
        seen: 0,
        correct: 0,
        firstTry: 0,
        wrongGuesses: 0,
      });
      entry.seen += 1;
      if (result.result === 'correct') {
        entry.correct += 1;
        if (result.attempts === 1) entry.firstTry += 1;
        entry.wrongGuesses += result.attempts - 1;
      } else {
        entry.wrongGuesses += result.attempts;
      }
    }
  }
  const hardest = Object.entries(perState)
    .filter(([, entry]) => entry.seen >= 2)
    .map(([id, entry]) => ({
      id,
      ...entry,
      accuracy: entry.firstTry / entry.seen,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.seen - a.seen)
    .slice(0, 8);
  return {
    runs: history.length,
    completedRuns: history.filter((run) => run.completed).length,
    accuracy: total ? correct / total : 0,
    perState,
    hardest,
  };
}

/** @param {number} ms */
export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export const MAP_WIDTH = 975;
export const MAP_HEIGHT = 610;

/**
 * Returns a viewBox that frames the given states with padding, clamped to
 * the map's bounds and kept at the map's aspect ratio.
 * @param {string[]} ids
 */
export function viewBoxForStates(ids) {
  const targets = ids.map((id) => stateById[id]).filter(Boolean);
  if (!targets.length) return { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  const x1 = Math.min(...targets.map((s) => s.cx - s.w / 2));
  const y1 = Math.min(...targets.map((s) => s.cy - s.h / 2));
  const x2 = Math.max(...targets.map((s) => s.cx + s.w / 2));
  const y2 = Math.max(...targets.map((s) => s.cy + s.h / 2));
  const padding = 40;
  const ratio = MAP_WIDTH / MAP_HEIGHT;
  let w = Math.max(x2 - x1 + padding * 2, 160);
  let h = Math.max(y2 - y1 + padding * 2, 160 / ratio);
  if (w / h < ratio) w = h * ratio;
  else h = w / ratio;
  w = Math.min(w, MAP_WIDTH);
  h = Math.min(h, MAP_HEIGHT);
  const x = Math.min(Math.max((x1 + x2) / 2 - w / 2, 0), MAP_WIDTH - w);
  const y = Math.min(Math.max((y1 + y2) / 2 - h / 2, 0), MAP_HEIGHT - h);
  return { x, y, w, h };
}
