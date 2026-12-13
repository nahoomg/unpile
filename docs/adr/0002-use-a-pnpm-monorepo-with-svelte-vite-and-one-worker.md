# 0002. Use a pnpm monorepo with Svelte, Vite and one Cloudflare Worker

- **Status:** accepted
- **Date:** 2026-12-02

## Context
Unpile has three parts that must agree on every byte: the app on the phone, the Worker, and the logic both of them run (API validators, crypto, extraction checks). One person builds and runs it on a $5 plan, in a week, and its users are on mid-range phones where bundle size matters.

## Decision
One pnpm workspace with three packages, all in TypeScript:
- `@unpile/core`: pure TypeScript shared by the app and the Worker, using only WebCrypto, `@noble/*` and `@hpke/core`. It exports its sources directly, with no build step.
- `@unpile/web`: a Svelte 5 app built with Vite 8, installed as a PWA through vite-plugin-pwa (`injectManifest`, our own service worker) and routed by a small hash router. No SvelteKit, because the app is a static bundle.
- `@unpile/worker`: one Cloudflare Worker with D1, R2, Email Routing and Cron Triggers. It also serves the built app as static assets.

Tests use Vitest 4.1 (with `@cloudflare/vitest-plugin`, so Worker tests run in workerd) and Playwright. TypeScript stays on 6.0 until typescript-eslint and svelte-check support 7. Scripts are `.ts` files run by Node's built-in type stripping.

## Alternatives considered
- **SvelteKit or Next.js:** server rendering and file routing we don't need, a larger runtime, and a second deploy target.
- **React:** larger bundles, and more code for the same reactivity.
- **Separate repositories for app and Worker:** shared types and crypto would drift, and every change would need two PRs.
- **A VPS with Node and Postgres:** servers to patch, more cost, and email intake to build by hand.
- **npm or Yarn workspaces:** slower installs and weaker dependency isolation than pnpm.

## Consequences
- Core must stay free of DOM, Workers and Node APIs; its tsconfig uses only the WebWorker lib, so a wrong import fails typecheck.
- Worker tests run in the real runtime, so they catch API differences that Node mocks would miss.
- pnpm 12 refuses unapproved build scripts and very new releases; `pnpm-workspace.yaml` approves only `esbuild` and `workerd`.
- The app and Worker deploy together with one `wrangler deploy`.
