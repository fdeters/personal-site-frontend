<script>
  import { formatDuration, stateById } from './game.js';

  /**
   * @type {{
   *   run: import('./game.js').RunRecord,
   *   timerOn: boolean,
   *   onplayagain: () => void,
   *   onpractice: () => void,
   *   onsettings: () => void
   * }}
   */
  let { run, timerOn, onplayagain, onpractice, onsettings } = $props();

  let percent = $derived(
    run.total ? Math.round((run.correct / run.total) * 100) : 0
  );
  let rows = $derived(
    Object.entries(run.results)
      .map(([id, result]) => ({
        id,
        name: stateById[id]?.name ?? id,
        ...result,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  );
  let missed = $derived(rows.filter((r) => r.result === 'missed'));
  let unanswered = $derived(run.total - run.answered);
</script>

<section class="results" aria-labelledby="results-heading">
  <h2 id="results-heading">
    {run.completed ? 'Finished!' : 'Run ended'}
  </h2>
  <dl class="headline">
    <div>
      <dt>Score</dt>
      <dd>{run.correct} / {run.total}</dd>
    </div>
    <div>
      <dt>Accuracy</dt>
      <dd>{percent}%</dd>
    </div>
    {#if timerOn}
      <div>
        <dt>Time</dt>
        <dd>{formatDuration(run.durationMs)}</dd>
      </div>
    {/if}
  </dl>

  <div class="actions">
    <button type="button" class="primary" onclick={onplayagain}
      >Play again</button
    >
    {#if missed.length + unanswered > 0}
      <button type="button" onclick={onpractice}
        >Practice the {missed.length + unanswered} missed</button
      >
    {/if}
    <button type="button" onclick={onsettings}>Change settings</button>
  </div>

  <details>
    <summary>Details for this run</summary>
    <ul class="facts">
      <li>Correct on the first try: {run.firstTry}</li>
      <li>Wrong guesses: {run.wrongGuesses}</li>
      {#if unanswered > 0}<li>Never reached: {unanswered}</li>{/if}
    </ul>
    <div class="table-scroll">
      <table>
        <caption class="sr-only">Result for each state in this run</caption>
        <thead>
          <tr
            ><th scope="col">State</th><th scope="col">Result</th><th
              scope="col">Tries</th
            ></tr
          >
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr>
              <th scope="row">{row.name}</th>
              <td>
                {#if row.result === 'missed'}Missed{:else if row.attempts === 1}First
                  try{:else}Correct{/if}
              </td>
              <td>{row.attempts}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</section>

<style>
  h2 {
    margin: 0 0 12px;
    font-size: 30px;
    font-weight: 850;
    letter-spacing: -0.04em;
  }

  .headline {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin: 0 0 18px;
  }

  .headline div {
    min-width: 120px;
    padding: 12px 18px;
    border: 2px solid var(--site-text);
    background: var(--tool-card-bg);
    color: var(--tool-card-text);
  }

  dt {
    font-size: 13px;
    font-weight: 700;
    text-transform: uppercase;
  }

  dd {
    margin: 0;
    font-size: 30px;
    font-weight: 850;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 18px;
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

  summary {
    min-height: 44px;
    padding-top: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .facts {
    margin: 4px 0 12px;
    padding-left: 20px;
    list-style: disc;
  }

  .table-scroll {
    max-height: 360px;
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
</style>
