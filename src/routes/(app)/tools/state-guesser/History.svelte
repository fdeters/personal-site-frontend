<script>
  import {
    aggregateStats,
    bestTimes,
    formatDuration,
    stateById,
  } from './game.js';

  /**
   * @type {{
   *   history: import('./game.js').RunRecord[],
   *   onclear: () => void
   * }}
   */
  let { history, onclear } = $props();

  let stats = $derived(aggregateStats(history));
  let best = $derived(bestTimes(history));
  let confirming = $state(false);
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const modeLabel = { click: 'Click', type: 'Type' };
</script>

<section class="history" aria-labelledby="history-heading">
  <h2 id="history-heading">Your history</h2>
  {#if history.length === 0}
    <p class="empty">No runs yet. Finish a game and it will show up here.</p>
  {:else}
    <dl class="headline">
      <div>
        <dt>Runs</dt>
        <dd>{stats.runs}</dd>
      </div>
      <div>
        <dt>Finished</dt>
        <dd>{stats.completedRuns}</dd>
      </div>
      <div>
        <dt>Overall accuracy</dt>
        <dd>{Math.round(stats.accuracy * 100)}%</dd>
      </div>
    </dl>

    {#if best.length}
      <h3>Best times</h3>
      <ul class="plain">
        {#each best as entry (entry.mode + entry.total)}
          <li>
            <strong>{formatDuration(entry.durationMs)}</strong>
            · {entry.total} states · {modeLabel[entry.mode]} mode
          </li>
        {/each}
      </ul>
    {/if}

    {#if stats.hardest.length}
      <h3>Trickiest states</h3>
      <ul class="plain">
        {#each stats.hardest as entry (entry.id)}
          <li>
            {stateById[entry.id].name}: first try {entry.firstTry} of {entry.seen}
          </li>
        {/each}
      </ul>
    {/if}

    <details>
      <summary>Recent runs</summary>
      <div class="table-scroll">
        <table>
          <caption class="sr-only">Recent runs</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Mode</th>
              <th scope="col">Score</th>
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {#each history.slice(0, 20) as run (run.id)}
              <tr>
                <th scope="row">{dateFormat.format(new Date(run.date))}</th>
                <td>{modeLabel[run.mode] ?? run.mode}</td>
                <td>{run.correct}/{run.total}</td>
                <td>{run.durationMs ? formatDuration(run.durationMs) : '–'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </details>

    <div class="clear">
      {#if confirming}
        <span>Delete all saved runs?</span>
        <button
          type="button"
          onclick={() => {
            onclear();
            confirming = false;
          }}>Yes, delete</button
        >
        <button type="button" onclick={() => (confirming = false)}
          >Cancel</button
        >
      {:else}
        <button type="button" onclick={() => (confirming = true)}
          >Clear history</button
        >
      {/if}
    </div>
  {/if}
</section>

<style>
  h2 {
    margin: 0 0 12px;
    font-size: 24px;
    font-weight: 850;
    letter-spacing: -0.03em;
  }

  h3 {
    margin: 16px 0 6px;
    font-weight: 800;
  }

  .empty {
    color: var(--site-muted);
  }

  .headline {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 0;
  }

  .headline div {
    min-width: 110px;
    padding: 10px 16px;
    border: 1px solid var(--site-border);
  }

  dt {
    font-size: 13px;
    font-weight: 700;
    text-transform: uppercase;
  }

  dd {
    margin: 0;
    font-size: 24px;
    font-weight: 850;
  }

  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .plain li {
    padding: 3px 0;
  }

  summary {
    min-height: 44px;
    margin-top: 10px;
    padding-top: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .table-scroll {
    max-height: 320px;
    overflow: auto;
    border: 1px solid var(--site-border);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 8px 12px;
    border-bottom: 1px solid var(--site-border);
    text-align: left;
  }

  thead th {
    position: sticky;
    top: 0;
    background: var(--site-surface);
  }

  .clear {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 14px;
  }

  .clear button {
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--site-border);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
</style>
