<script>
  import { MAP_HEIGHT, MAP_WIDTH, states } from './game.js';

  /**
   * @type {{
   *   statuses?: Record<string, string>,
   *   viewBox: { x: number, y: number, w: number, h: number },
   *   interactive?: boolean,
   *   borders?: boolean,
   *   onpick?: (id: string) => void
   * }}
   */
  let {
    statuses = {},
    viewBox = $bindable(),
    interactive = true,
    borders = true,
    onpick = () => {},
  } = $props();

  const MIN_WIDTH = 90;
  const ASPECT = MAP_HEIGHT / MAP_WIDTH;
  // Tiny states get an invisible, larger tap target so fingers can hit them.
  const tapTargets = states.filter((s) => s.w < 32 || s.h < 32);
  const overlayStatuses = ['target', 'hint', 'flash-correct', 'flash-wrong'];

  /** @type {SVGSVGElement | undefined} */
  let svg = $state();
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let moved = false;
  /** @type {{ x: number, y: number, box: typeof viewBox } | null} */
  let panStart = null;
  /** @type {{ dist: number, box: typeof viewBox, mapX: number, mapY: number } | null} */
  let pinchStart = null;

  let zoomed = $derived(viewBox.w < MAP_WIDTH - 1);

  /** @param {{ x: number, y: number, w: number }} box */
  function clampBox(box) {
    const w = Math.min(Math.max(box.w, MIN_WIDTH), MAP_WIDTH);
    const h = w * ASPECT;
    return {
      x: Math.min(Math.max(box.x, 0), MAP_WIDTH - w),
      y: Math.min(Math.max(box.y, 0), MAP_HEIGHT - h),
      w,
      h,
    };
  }

  /**
   * Zoom while keeping the map point under (clientX, clientY) fixed.
   * @param {number} factor
   * @param {number} clientX
   * @param {number} clientY
   */
  function zoomAt(factor, clientX, clientY) {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const fx = (clientX - rect.left) / rect.width;
    const fy = (clientY - rect.top) / rect.height;
    const mapX = viewBox.x + fx * viewBox.w;
    const mapY = viewBox.y + fy * viewBox.h;
    const w = Math.min(Math.max(viewBox.w * factor, MIN_WIDTH), MAP_WIDTH);
    const h = w * ASPECT;
    viewBox = clampBox({ x: mapX - fx * w, y: mapY - fy * h, w });
  }

  /** @param {number} factor */
  function zoomCentered(factor) {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function resetView() {
    viewBox = { x: 0, y: 0, w: MAP_WIDTH, h: MAP_HEIGHT };
  }

  /** @param {PointerEvent} event */
  function handlePointerDown(event) {
    if (!svg) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      moved = false;
      panStart = { x: event.clientX, y: event.clientY, box: { ...viewBox } };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const rect = svg.getBoundingClientRect();
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      pinchStart = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        box: { ...viewBox },
        mapX: viewBox.x + ((midX - rect.left) / rect.width) * viewBox.w,
        mapY: viewBox.y + ((midY - rect.top) / rect.height) * viewBox.h,
      };
      panStart = null;
      moved = true;
    }
  }

  /** @param {PointerEvent} event */
  function handlePointerMove(event) {
    if (!svg || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const rect = svg.getBoundingClientRect();

    if (pointers.size >= 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const w = Math.min(
        Math.max(pinchStart.box.w * (pinchStart.dist / dist), MIN_WIDTH),
        MAP_WIDTH
      );
      const h = w * ASPECT;
      const fx = ((a.x + b.x) / 2 - rect.left) / rect.width;
      const fy = ((a.y + b.y) / 2 - rect.top) / rect.height;
      viewBox = clampBox({
        x: pinchStart.mapX - fx * w,
        y: pinchStart.mapY - fy * h,
        w,
      });
    } else if (panStart) {
      const dx = event.clientX - panStart.x;
      const dy = event.clientY - panStart.y;
      if (!moved && Math.hypot(dx, dy) < 8) return;
      moved = true;
      viewBox = clampBox({
        x: panStart.box.x - (dx / rect.width) * panStart.box.w,
        y: panStart.box.y - (dy / rect.height) * panStart.box.h,
        w: panStart.box.w,
      });
    }
  }

  /** @param {PointerEvent} event */
  function handlePointerEnd(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) panStart = null;
  }

  /** @param {MouseEvent} event */
  function handleClick(event) {
    if (!interactive || moved) return;
    const target = /** @type {Element} */ (event.target).closest('[data-id]');
    const id = target?.getAttribute('data-id');
    if (id) onpick(id);
  }

  $effect(() => {
    const element = svg;
    if (!element) return;
    /** @param {WheelEvent} event */
    const onWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomAt(Math.exp(event.deltaY * 0.01), event.clientX, event.clientY);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  });
</script>

<div class="map-wrap">
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <svg
    bind:this={svg}
    class="map"
    class:interactive
    class:borderless={!borders}
    viewBox="{viewBox.x} {viewBox.y} {viewBox.w} {viewBox.h}"
    role="img"
    aria-label="Map of the United States"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerEnd}
    onpointercancel={handlePointerEnd}
    onclick={handleClick}
  >
    {#each states as state (state.id)}
      <path
        class="state {statuses[state.id] ?? ''}"
        d={state.d}
        data-id={state.id}
      />
    {/each}
    {#each states.filter( (s) => overlayStatuses.includes(statuses[s.id]) ) as state (state.id)}
      <path
        class="overlay {statuses[state.id]}"
        d={state.d}
        pointer-events="none"
      />
    {/each}
    {#each tapTargets as state (state.id)}
      <circle
        class="tap-target"
        cx={state.cx}
        cy={state.cy}
        r="13"
        data-id={state.id}
      />
    {/each}
  </svg>
  <div class="map-controls" role="group" aria-label="Map zoom controls">
    <button type="button" aria-label="Zoom in" onclick={() => zoomCentered(0.6)}
      >+</button
    >
    <button
      type="button"
      aria-label="Zoom out"
      onclick={() => zoomCentered(1 / 0.6)}>−</button
    >
    <button
      type="button"
      class="reset"
      aria-label="Reset map view"
      disabled={!zoomed}
      onclick={resetView}>⤢</button
    >
  </div>
</div>

<style>
  .map-wrap {
    position: relative;
    border: 2px solid var(--site-text);
    background: var(--map-water);
  }

  .map {
    display: block;
    width: 100%;
    height: auto;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }

  .state {
    fill: var(--map-land);
    stroke: var(--map-stroke);
    stroke-width: 0.9;
    stroke-linejoin: round;
    transition: fill 120ms;
    vector-effect: non-scaling-stroke;
  }

  .interactive
    .state:hover:not(.muted):not(.correct):not(.corrected):not(.missed) {
    fill: var(--map-hover);
  }

  .state.muted {
    fill: var(--map-muted);
  }

  /* A same-colored hairline hides anti-aliasing seams between states. */
  .borderless .state {
    stroke: var(--map-land);
    stroke-width: 0.6;
  }

  .borderless .state.muted,
  .borderless .state:hover {
    fill: var(--map-land);
  }

  .borderless .state.correct {
    fill: var(--map-correct);
    stroke: var(--map-correct);
  }

  .borderless .state.corrected {
    fill: var(--map-corrected);
    stroke: var(--map-corrected);
  }

  .borderless .state.missed,
  .borderless .state.flash-wrong {
    fill: var(--map-missed);
    stroke: var(--map-missed);
  }

  .borderless .state.flash-correct {
    fill: var(--map-correct);
    stroke: var(--map-correct);
  }

  .state.correct {
    fill: var(--map-correct);
  }

  .state.corrected {
    fill: var(--map-corrected);
  }

  .state.missed {
    fill: var(--map-missed);
  }

  .state.flash-correct {
    fill: var(--map-correct);
  }

  .state.flash-wrong {
    fill: var(--map-missed);
  }

  .overlay {
    fill: none;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  .overlay.target {
    stroke: var(--site-accent);
    stroke-width: 4;
  }

  .overlay.hint {
    stroke: var(--map-hint);
    stroke-width: 3;
    stroke-dasharray: 6 4;
  }

  .overlay.flash-correct,
  .overlay.flash-wrong {
    stroke: var(--site-text);
    stroke-width: 3;
  }

  .tap-target {
    fill: transparent;
    stroke: none;
  }

  .map-controls {
    position: absolute;
    right: 8px;
    bottom: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .map-controls button {
    width: 44px;
    height: 44px;
    border: 2px solid var(--site-text);
    background: var(--site-surface);
    color: var(--site-text);
    font-size: 22px;
    font-weight: 800;
    line-height: 1;
    cursor: pointer;
  }

  .map-controls button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
