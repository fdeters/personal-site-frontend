# personal-site-frontend

My personal site frontend. Built with SvelteKit + Vite.
Topic links are stored in `src/lib/data/topics.json`. Tailwind CSS for styling,
and Prettier for code formatting.

## To Do

None right now.

## Feature research

Requirements, architecture considerations, security guidance, and unresolved
product questions for persistent ranked-choice elections are recorded in
[`docs/ranked-choice-elections-research.md`](docs/ranked-choice-elections-research.md).

## Developing

Name new feature branches like this: `feature/<name>`. For example, `feature/dark-mode`.

## Building

Use Node.js 26 and the pnpm version range specified by
`devEngines.packageManager` in `package.json`.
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
from the `engines.node` setting in `package.json` and installs pnpm with `npm install --prefix .pnpm-cli` (in `vercel.json`) so npm
never evaluates `devEngines.packageManager`. Keep its version range in sync with
that field.

## Images

Use `<enhanced:img>` from `@sveltejs/enhanced-img` for photos so the build
generates AVIF/WebP and a `srcset`. Keep the source image modestly sized (for
example, about 1600px wide) and set `sizes` to match the rendered width.

## Testing

Run the formatting and unit test checks with `pnpm lint` and `pnpm test`.
For browser-based accessibility checks,
install Chromium once with `pnpm exec playwright install chromium`, then run
`pnpm test:a11y`. The accessibility suite starts its own local server and scans
each route and the ranked-choice voting flow in both light and dark modes.
These automated checks do not replace manual accessibility testing.

Copilot cloud-agent sessions install the same Node.js and pnpm versions using
`.github/workflows/copilot-setup-steps.yml`.
