# Project instructions

- Use Node.js 26 and a pnpm version satisfying `devEngines.packageManager` in
  `package.json` (the source of truth; do not hardcode a version elsewhere).
  Install dependencies with `pnpm install --frozen-lockfile`; do not introduce
  another package manager or lockfile.
- Node 26 does not ship Corepack. If `pnpm` is missing, run
  `npm install --global pnpm@<range from devEngines>` (for example
  `pnpm@^12.18.0`); installing it is expected and needs no extra confirmation.
  Do not use `npx pnpm`: npm enforces `devEngines.packageManager` and fails
  with `EBADDEVENGINES` inside this repo (`onFail` is `error`). Cloud agent sessions on
  Actions get pnpm from `.github/workflows/copilot-setup-steps.yml`; Cloud
  sandbox sessions do not run that job.
- Keep changes consistent with the existing SvelteKit, Tailwind CSS, and
  Prettier setup. Update this file and `README.md` when development commands or
  project conventions change.
- Run `pnpm check`, `pnpm test`, `pnpm format:check`, and `pnpm build` for
  changes that affect application code or dependencies.
