<script>
  import { onMount } from 'svelte';
  import History from './History.svelte';
  import Map from './Map.svelte';
  import Results from './Results.svelte';
  import SettingsForm from './Settings.svelte';
  import {
    DEFAULT_SETTINGS,
    HISTORY_KEY,
    MAP_HEIGHT,
    MAP_WIDTH,
    SETTINGS_KEY,
    activeStateIds,
    addRun,
    buildQueue,
    createRunRecord,
    currentTarget,
    formatDuration,
    matchesState,
    sanitizeHistory,
    sanitizeSettings,
    skipState,
    startGame,
    stateById,
    submitGuess,
    summarize,
    viewBoxForStates,
  } from './game.js';

  const FULL_VIEW = { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };

  /** @type {'setup' | 'playing' | 'results'} */
  let phase = $state('setup');
  let settings = $state(structuredClone(DEFAULT_SETTINGS));
  /** @type {import('./game.js').RunRecord[]} */
  let history = $state([]);
  let loaded = $state(false);
  /** @type {import('./game.js').Settings} */
  let runSettings = $state(structuredClone(DEFAULT_SETTINGS));
  let game = $state(/** @type {import('./game.js').GameState | null} */ (null));
  let lastRun = $state(
    /** @type {import('./game.js').RunRecord | null} */ (null)
  );
  /** @type {string[]} */
  let missedIds = $state([]);
  let viewBox = $state({ ...FULL_VIEW });
  let message = $state('');
  /** @type {{ id: string, kind: string } | null} */
  let flash = $state(null);
  let hintCount = $state(0);
  let guess = $state('');
  /** @type {HTMLInputElement | undefined} */
  let guessInput = $state();
  let elapsedMs = $state(0);
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticker;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let flashTimer;
  let startedAt = 0;
  let zoomHintUsed = false;

  let target = $derived(game ? currentTarget(game) : null);
  let targetState = $derived(target ? stateById[target] : null);
  let inPlay = $derived(new Set(game?.queue ?? []));
  let timerOn = $derived(runSettings.timer !== 'off');
  let limitMs = $derived(runSettings.countdownMinutes * 60000);
  let timerLabel = $derived(
    runSettings.timer === 'countdown'
      ? formatDuration(Math.max(0, limitMs - elapsedMs) + 999)
      : formatDuration(elapsedMs)
  );
  let hints = $derived(
    [
      runSettings.hintRegion && 'region',
      runSettings.hintFirstLetter && runSettings.mode === 'type' && 'letter',
      runSettings.hintZoom && 'zoom',
    ].filter(Boolean)
  );
  let shownHints = $derived(hints.slice(0, hintCount));
  let regionIds = $derived(
    targetState
      ? activeStateIds(runSettings).filter(
          (id) => stateById[id].region === targetState.region
        )
      : []
  );

  let statuses = $derived.by(() => {
    /** @type {Record<string, string>} */
    const result = {};
    if (phase === 'playing' && game) {
      if (runSettings.showBorders) {
        for (const state of Object.values(stateById)) {
          if (!inPlay.has(state.id)) result[state.id] = 'muted';
        }
      }
      if (runSettings.fillMap) {
        for (const [id, r] of Object.entries(game.results)) {
          result[id] =
            r.result === 'missed'
              ? 'missed'
              : r.attempts === 1
                ? 'correct'
                : 'corrected';
        }
      }
      if (runSettings.mode === 'click' && shownHints.includes('region')) {
        for (const id of regionIds) {
          if (!game.results[id] || !runSettings.fillMap) result[id] = 'hint';
        }
      }
      if (runSettings.mode === 'type' && target) result[target] = 'target';
    }
    if (flash) result[flash.id] = flash.kind;
    return result;
  });

  onMount(() => {
    try {
      const savedSettings = localStorage.getItem(SETTINGS_KEY);
      if (savedSettings) {
        settings = sanitizeSettings(JSON.parse(savedSettings));
      }
      const savedHistory = localStorage.getItem(HISTORY_KEY);
      if (savedHistory) history = sanitizeHistory(JSON.parse(savedHistory));
    } catch {
      // Unreadable saved data falls back to defaults.
    }
    loaded = true;
    return stopTimer;
  });

  $effect(() => {
    const snapshot = $state.snapshot(settings);
    if (!loaded) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage may be full or unavailable; the game still works.
    }
  });

  // Each new question starts without hints and drops any zoom a hint caused.
  $effect(() => {
    void target;
    hintCount = 0;
    if (zoomHintUsed) {
      viewBox = { ...FULL_VIEW };
      zoomHintUsed = false;
    }
  });

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage failures.
    }
  }

  function stopTimer() {
    clearInterval(ticker);
    ticker = undefined;
  }

  /** @param {string[] | null} queueOverride */
  function start(queueOverride = null) {
    runSettings = $state.snapshot(settings);
    const queue = queueOverride ?? buildQueue(runSettings, missedIds);
    game = startGame(queue, runSettings.maxAttempts);
    viewBox = { ...FULL_VIEW };
    message = '';
    flash = null;
    guess = '';
    elapsedMs = 0;
    zoomHintUsed = false;
    stopTimer();
    startedAt = performance.now();
    if (runSettings.timer !== 'off') {
      ticker = setInterval(() => {
        elapsedMs = performance.now() - startedAt;
        if (
          runSettings.timer === 'countdown' &&
          elapsedMs >= runSettings.countdownMinutes * 60000
        ) {
          finish();
        }
      }, 250);
    }
    phase = 'playing';
    if (runSettings.mode === 'type') queueMicrotask(() => guessInput?.focus());
  }

  function finish() {
    if (!game || phase !== 'playing') return;
    stopTimer();
    const used =
      runSettings.timer === 'off' ? 0 : performance.now() - startedAt;
    const duration =
      runSettings.timer === 'countdown' ? Math.min(used, limitMs) : used;
    lastRun = createRunRecord(game, runSettings, Math.round(duration));
    missedIds = summarize(game).missedIds;
    history = addRun(history, lastRun);
    saveHistory();
    flash = null;
    phase = 'results';
  }

  /**
   * @param {string} id
   * @param {string} kind
   */
  function flashState(id, kind) {
    clearTimeout(flashTimer);
    flash = { id, kind };
    flashTimer = setTimeout(() => (flash = null), 900);
  }

  /** @param {boolean} correct @param {string} guessedId */
  function answer(correct, guessedId) {
    if (!game || !target) return;
    const answered = target;
    const name = stateById[answered].name;
    const { game: next, outcome } = submitGuess(game, correct);
    const left = next.maxAttempts > 0 ? next.maxAttempts - next.attempts : null;
    game = next;
    if (outcome === 'correct') {
      message = `Correct, ${name}!`;
      flashState(answered, 'flash-correct');
    } else if (outcome === 'revealed') {
      message =
        runSettings.mode === 'click'
          ? `Out of tries. ${name} is highlighted on the map.`
          : `Out of tries. It was ${name}.`;
      flashState(answered, 'flash-wrong');
    } else {
      message =
        runSettings.mode === 'click'
          ? `That’s ${stateById[guessedId].name}. Try again${left === null ? '.' : ` (${left} left).`}`
          : `Not quite. Try again${left === null ? '.' : ` (${left} left).`}`;
      if (runSettings.mode === 'click') flashState(guessedId, 'flash-wrong');
    }
    if (next.done) finish();
  }

  /** @param {string} id */
  function pick(id) {
    if (phase !== 'playing' || !game || !target) return;
    if (runSettings.mode !== 'click') return;
    if (runSettings.showBorders && !inPlay.has(id)) return;
    if (runSettings.fillMap && game.results[id]) return;
    answer(id === target, id);
  }

  /** @param {SubmitEvent} event */
  function submitGuessText(event) {
    event.preventDefault();
    if (!target || !guess.trim()) return;
    const correct = matchesState(guess, target);
    answer(correct, target);
    if (correct || game?.results[target]) {
      guess = '';
    } else {
      guessInput?.select();
    }
  }

  function skip() {
    if (!game || !target) return;
    const name = stateById[target].name;
    const skipped = target;
    game = skipState(game);
    message = `Skipped. That was ${name}.`;
    flashState(skipped, 'flash-wrong');
    guess = '';
    if (game.done) finish();
  }

  function useHint() {
    if (hintCount >= hints.length || !targetState) return;
    hintCount += 1;
    if (hints[hintCount - 1] === 'zoom') {
      viewBox = viewBoxForStates(
        runSettings.mode === 'type' ? [targetState.id] : regionIds
      );
      zoomHintUsed = true;
    }
  }

  function practiceMissed() {
    start(missedIds);
  }

  function clearHistory() {
    history = [];
    saveHistory();
  }

  let letterHint = $derived(
    targetState
      ? `${targetState.name[0]} ${targetState.name
          .slice(1)
          .replace(/[^ ]/g, '_')
          .split('')
          .join(' ')} (${targetState.name.length} characters)`
      : ''
  );
</script>

<svelte:head>
  <title>State Guesser – forrestdeters.com</title>
</svelte:head>

<main class="game-tool" id="main-content" tabindex="-1">
  <nav class="tool-breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li><a href="/">Forrest Deters</a></li>
      <li aria-hidden="true">›</li>
      <li><a href="/tools">Tools and Games</a></li>
      <li aria-hidden="true">›</li>
      <li aria-current="page">State Guesser</li>
    </ol>
  </nav>
  <h1>State Guesser</h1>

  {#if phase === 'setup'}
    <p class="intro">
      Learn the 50 states your way. No paywalls, no forced timer, and the map
      fills in as you go.
    </p>
    <SettingsForm
      bind:settings
      missedCount={missedIds.length}
      onstart={() => start()}
    />
    <hr />
    <History {history} onclear={clearHistory} />
  {:else if phase === 'playing' && game}
    <div class="hud">
      <div class="prompt">
        {#if runSettings.mode === 'click'}
          <span class="label">Find</span>
          <strong class="name">{targetState?.name}</strong>
        {:else}
          <span class="label">Which state is outlined?</span>
        {/if}
      </div>
      <div class="meta">
        <span aria-label="Progress"
          >{Object.keys(game.results).length} / {game.queue.length}</span
        >
        {#if timerOn}
          <span
            class="timer"
            role="timer"
            aria-label={runSettings.timer === 'countdown'
              ? 'Time remaining'
              : 'Time elapsed'}>{timerLabel}</span
          >
        {/if}
      </div>
    </div>

    {#if runSettings.mode === 'type'}
      <form class="type-form" onsubmit={submitGuessText}>
        <label class="sr-only" for="guess">State name</label>
        <input
          id="guess"
          bind:this={guessInput}
          bind:value={guess}
          type="text"
          autocomplete="off"
          autocapitalize="words"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="go"
          placeholder="Type the state name"
        />
        <button class="primary" type="submit">Guess</button>
      </form>
    {/if}

    <p class="message" role="status" aria-live="polite">{message}</p>
    {#if shownHints.length}
      <ul class="hint-list">
        {#if shownHints.includes('region')}
          <li>Region: {targetState?.region}</li>
        {/if}
        {#if shownHints.includes('letter')}
          <li>{letterHint}</li>
        {/if}
        {#if shownHints.includes('zoom')}
          <li>Zoomed in on the area.</li>
        {/if}
      </ul>
    {/if}

    <Map
      {statuses}
      bind:viewBox
      borders={runSettings.showBorders}
      interactive={runSettings.mode === 'click'}
      onpick={pick}
    />
    <p class="map-help">Pinch or use the buttons to zoom, drag to pan.</p>

    <div class="controls">
      <button
        type="button"
        onclick={useHint}
        disabled={hintCount >= hints.length}
        >Hint{hints.length ? ` (${hints.length - hintCount})` : ''}</button
      >
      <button type="button" onclick={skip}>Skip</button>
      <button type="button" onclick={finish}>End run</button>
    </div>

    <div class="legend" aria-hidden="true">
      <span><i class="swatch correct"></i> First try</span>
      <span><i class="swatch corrected"></i> Needed retries</span>
      <span><i class="swatch missed"></i> Missed</span>
    </div>
  {:else if phase === 'results' && lastRun}
    <Results
      run={lastRun}
      timerOn={runSettings.timer !== 'off'}
      onplayagain={() => start()}
      onpractice={practiceMissed}
      onsettings={() => (phase = 'setup')}
    />
    <div class="finished-map">
      <Map
        statuses={Object.fromEntries(
          Object.entries(lastRun.results).map(([id, r]) => [
            id,
            r.result === 'missed'
              ? 'missed'
              : r.attempts === 1
                ? 'correct'
                : 'corrected',
          ])
        )}
        bind:viewBox
        interactive={false}
      />
    </div>
    <hr />
    <History {history} onclear={clearHistory} />
  {/if}
</main>

<style>
  .game-tool {
    --map-water: #dfe9ea;
    --map-land: #f0cf88;
    --map-hover: #e7bd69;
    --map-muted: #cfc8b8;
    --map-stroke: #242323;
    --map-correct: #7bbf7a;
    --map-corrected: #f2a64a;
    --map-missed: #d9695a;
    --map-hint: #1c5f8a;
    max-width: 1000px;
    margin: 0 auto;
    padding: clamp(20px, 4vw, 36px);
    border: 2px solid var(--tool-frame);
    background: var(--site-surface);
    box-shadow: 8px 8px 0 var(--tool-shadow);
  }

  :global(:root[data-theme='dark']) .game-tool {
    --map-water: #1b2b30;
    --map-land: #7a6a4a;
    --map-hover: #94825a;
    --map-muted: #2c3a3d;
    --map-stroke: #14191b;
    --map-correct: #4c9a54;
    --map-corrected: #c9892e;
    --map-missed: #b5493d;
    --map-hint: #7fc4ee;
  }

  h1 {
    margin-bottom: 12px;
    font-size: clamp(34px, 5vw, 54px);
    line-height: 1.05;
    font-weight: 850;
    letter-spacing: -0.055em;
  }

  .intro {
    margin-bottom: 20px;
    color: var(--site-muted);
  }

  hr {
    margin: 28px 0;
    border-color: var(--site-border);
  }

  .hud {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    margin-bottom: 10px;
    padding: 10px 14px;
    border: 2px solid var(--site-text);
    background: var(--tool-card-bg);
    color: var(--tool-card-text);
  }

  .label {
    margin-right: 8px;
    font-weight: 700;
  }

  .name {
    font-size: clamp(24px, 6vw, 34px);
    font-weight: 850;
  }

  .meta {
    display: flex;
    gap: 16px;
    font-size: 18px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }

  .type-form {
    display: flex;
    gap: 8px;
    margin-bottom: 8px;
  }

  .type-form input {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    padding: 0 12px;
    border: 2px solid var(--site-text);
    background: var(--site-surface);
    color: var(--site-text);
    font-size: 18px;
  }

  .message {
    min-height: 1.5em;
    margin: 4px 0;
    font-weight: 700;
  }

  .hint-list {
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
    color: var(--site-muted);
    font-weight: 700;
  }

  .map-help {
    margin: 6px 0 0;
    color: var(--site-muted);
    font-size: 14px;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 12px;
  }

  button {
    min-height: 48px;
    padding: 0 18px;
    border: 2px solid var(--site-text);
    background: transparent;
    color: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  button.primary {
    background: var(--tool-card-bg);
    color: var(--tool-card-text);
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin-top: 12px;
    color: var(--site-muted);
    font-size: 14px;
  }

  .swatch {
    display: inline-block;
    width: 14px;
    height: 14px;
    margin-right: 4px;
    border: 1px solid var(--site-text);
    vertical-align: -2px;
  }

  .swatch.correct {
    background: var(--map-correct);
  }

  .swatch.corrected {
    background: var(--map-corrected);
  }

  .swatch.missed {
    background: var(--map-missed);
  }

  .finished-map {
    margin-top: 20px;
  }

  @media (max-width: 480px) {
    .game-tool {
      padding: 20px 0;
      border: 0;
      background: transparent;
      box-shadow: none;
    }
  }
</style>
