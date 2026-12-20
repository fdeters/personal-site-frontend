<script>
  import { DEFAULT_SETTINGS, REGIONS, activeStateIds, states } from './game.js';

  /**
   * @type {{
   *   settings: import('./game.js').Settings,
   *   missedCount?: number,
   *   onstart: () => void
   * }}
   */
  let { settings = $bindable(), missedCount = 0, onstart } = $props();

  let count = $derived(activeStateIds(settings).length);
  let attemptOptions = [
    { value: 0, label: 'Unlimited' },
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
  ];

  /** @param {string} region */
  function toggleRegion(region) {
    settings.regions = settings.regions.includes(region)
      ? settings.regions.filter((r) => r !== region)
      : [...settings.regions, region];
  }

  /** @param {string} id */
  function toggleState(id) {
    settings.excluded = settings.excluded.includes(id)
      ? settings.excluded.filter((s) => s !== id)
      : [...settings.excluded, id];
  }

  function resetSettings() {
    Object.assign(settings, structuredClone(DEFAULT_SETTINGS));
  }
</script>

<form
  class="settings"
  onsubmit={(event) => {
    event.preventDefault();
    if (count > 0) onstart();
  }}
>
  <fieldset>
    <legend>How do you want to answer?</legend>
    <div class="choices">
      <label class="choice">
        <input type="radio" bind:group={settings.mode} value="click" />
        <span
          ><strong>Click the state</strong> Find the named state on the map.</span
        >
      </label>
      <label class="choice">
        <input type="radio" bind:group={settings.mode} value="type" />
        <span><strong>Type the name</strong> Name the highlighted state.</span>
      </label>
    </div>
  </fieldset>

  <fieldset>
    <legend>Map</legend>
    <label class="check">
      <input type="checkbox" bind:checked={settings.fillMap} />
      <span>Fill in the map as I answer</span>
    </label>
    <p class="help">
      Turn this off to treat every question in isolation, with no progress shown
      on the map.
    </p>
    <label class="check">
      <input type="checkbox" bind:checked={settings.showBorders} />
      <span>Show state borders</span>
    </label>
    <p class="help">
      Turn this off for a spatial challenge: every state looks like the same
      landmass, so you have to know where things are.
    </p>
    <label class="check">
      <input type="checkbox" bind:checked={settings.showInsets} />
      <span>Include Alaska and Hawaii (shown as insets)</span>
    </label>
  </fieldset>

  <fieldset>
    <legend>Timer</legend>
    <div class="row">
      <label class="check">
        <input type="radio" bind:group={settings.timer} value="off" />
        <span>None</span>
      </label>
      <label class="check">
        <input type="radio" bind:group={settings.timer} value="stopwatch" />
        <span>Stopwatch</span>
      </label>
      <label class="check">
        <input type="radio" bind:group={settings.timer} value="countdown" />
        <span>Countdown</span>
      </label>
    </div>
    {#if settings.timer === 'countdown'}
      <label class="field">
        <span>Minutes</span>
        <input
          type="number"
          min="1"
          max="120"
          inputmode="numeric"
          bind:value={settings.countdownMinutes}
        />
      </label>
    {/if}
  </fieldset>

  <fieldset>
    <legend>Questions</legend>
    <div class="row">
      <label class="field">
        <span>Tries per state</span>
        <select bind:value={settings.maxAttempts}>
          {#each attemptOptions as option (option.value)}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      </label>
      <label class="field">
        <span>Order</span>
        <select bind:value={settings.order}>
          <option value="random">Random</option>
          <option value="alphabetical">Alphabetical</option>
          <option value="region">By region</option>
          <option value="missed">Missed states first</option>
        </select>
      </label>
    </div>
    {#if settings.order === 'missed'}
      <p class="help">
        {missedCount
          ? `${missedCount} states from your last run come first.`
          : 'Finish a run first and any states you missed will come first.'}
      </p>
    {/if}
  </fieldset>

  <fieldset>
    <legend>Which states?</legend>
    <div class="row">
      {#each REGIONS as region (region)}
        <label class="check">
          <input
            type="checkbox"
            checked={settings.regions.includes(region)}
            onchange={() => toggleRegion(region)}
          />
          <span>{region}</span>
        </label>
      {/each}
    </div>
    <details class="state-picker">
      <summary>Pick individual states</summary>
      <div class="row picker-actions">
        <button type="button" onclick={() => (settings.excluded = [])}
          >Include all</button
        >
        <button
          type="button"
          onclick={() => (settings.excluded = states.map((s) => s.id))}
          >Exclude all</button
        >
      </div>
      <div class="state-grid">
        {#each states.filter( (s) => settings.regions.includes(s.region) ) as state (state.id)}
          <label class="check">
            <input
              type="checkbox"
              checked={!settings.excluded.includes(state.id)}
              onchange={() => toggleState(state.id)}
            />
            <span>{state.name}</span>
          </label>
        {/each}
      </div>
    </details>
  </fieldset>

  <fieldset>
    <legend>Hints (available on request)</legend>
    <div class="row">
      <label class="check">
        <input type="checkbox" bind:checked={settings.hintRegion} />
        <span>Region</span>
      </label>
      <label class="check">
        <input type="checkbox" bind:checked={settings.hintFirstLetter} />
        <span>First letter (typing)</span>
      </label>
      <label class="check">
        <input type="checkbox" bind:checked={settings.hintZoom} />
        <span>Zoom in</span>
      </label>
    </div>
  </fieldset>

  <div class="actions">
    <button class="primary" type="submit" disabled={count === 0}>
      Start · {count}
      {count === 1 ? 'state' : 'states'}
    </button>
    <button type="button" class="link" onclick={resetSettings}
      >Reset to defaults</button
    >
  </div>
  {#if count === 0}
    <p class="help" role="status">Select at least one state to play.</p>
  {/if}
</form>

<style>
  .settings {
    display: grid;
    gap: 18px;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 14px 16px 16px;
    border: 1px solid var(--site-border);
  }

  legend {
    padding: 0 6px;
    font-weight: 800;
  }

  .choices {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  }

  .choice {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 12px;
    border: 2px solid var(--site-border);
    cursor: pointer;
  }

  .choice:has(input:checked) {
    border-color: var(--site-text);
    background: var(--tool-card-bg);
    color: var(--tool-card-text);
  }

  .choice strong {
    display: block;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    cursor: pointer;
  }

  input[type='checkbox'],
  input[type='radio'] {
    flex: none;
    width: 22px;
    height: 22px;
    accent-color: var(--site-accent);
  }

  .field {
    display: grid;
    gap: 4px;
    margin-top: 6px;
    font-weight: 700;
  }

  .field :is(select, input) {
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid var(--site-border);
    background: var(--site-surface);
    color: var(--site-text);
    font-weight: 400;
  }

  .help {
    margin: 0 0 6px;
    color: var(--site-muted);
    font-size: 14px;
  }

  .state-picker {
    margin-top: 6px;
  }

  .state-picker summary {
    min-height: 44px;
    padding-top: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .state-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 0 12px;
  }

  .picker-actions button,
  .link {
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--site-border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
  }

  .primary {
    min-height: 52px;
    padding: 0 28px;
    border: 2px solid var(--site-text);
    background: var(--tool-card-bg);
    color: var(--tool-card-text);
    font-size: 18px;
    font-weight: 800;
    cursor: pointer;
  }

  .primary:hover:not(:disabled) {
    background: var(--tool-card-hover);
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
