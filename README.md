# personal-site-frontend

My personal site frontend. Built with SvelteKit + Vite.
Topic links are stored in `src/lib/data/topics.json`. Tailwind CSS for styling,
and Prettier for code formatting.

## To Do

None right now.

## State Guesser

`/tools/state-guesser` is a map quiz of the 50 states. Map paths in
`src/lib/data/us-states.json` were generated from the `us-atlas` Albers USA
TopoJSON (public domain US Census data, ISC-licensed package), which places
Alaska and Hawaii as insets. Game logic lives in
`src/routes/(app)/tools/state-guesser/game.js` and is covered by `pnpm test`.

## Feature research

Requirements, architecture considerations, security guidance, and unresolved
product questions for persistent ranked-choice elections are recorded in
[`docs/ranked-choice-elections-research.md`](docs/ranked-choice-elections-research.md).

## Developing

Name new feature branches like this: `feature/<name>`. For example, `feature/dark-mode`.

## Building

Use Node.js 26 and pnpm 12.18.0 (the version specified by `packageManager`).
To install dependencies and create a production version of the app:

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm format:check
pnpm build
```

You can preview the production build with `pnpm preview`.

The default build uses `@sveltejs/adapter-vercel`. Vercel selects Node.js 26
from the `engines.node` setting in `package.json` and uses the pinned pnpm
version from the install command in `vercel.json` (keep it in sync with
`packageManager`).

## Testing

Run the formatting and unit test checks with `pnpm lint` and `pnpm test`.
For browser-based accessibility checks,
install Chromium once with `pnpm exec playwright install chromium`, then run
`pnpm test:a11y`. The accessibility suite starts its own local server and scans
each route and the ranked-choice voting flow in both light and dark modes.
These automated checks do not replace manual accessibility testing.

Copilot cloud-agent sessions install the same Node.js and pnpm versions using
`.github/workflows/copilot-setup-steps.yml`.
