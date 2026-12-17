# AlgoVerse – DSA Visualizer

Angular 22 (standalone, signals, zoneless, SSR prerender for `/`), Tailwind CSS v4, SCSS component
styles, Vitest via `ng test`. **No backend** – all data is generated or mocked in `src/app/data/mocks`.

Detailed conventions live in `.claude/rules/` (architecture, angular, visualization, state, styling, testing).

## Commands

- `npm start` – dev server on http://localhost:4200
- `npx ng build` – production build (+ prerender of `/`)
- `npm run test:ci` / `npm run test:vitest` – all specs via the Angular CLI builder / plain Vitest
  (both must pass; `npx ng test --watch=false --include="src/app/features/sorting/**/*.spec.ts"` for one area)
- `npm run lint` (`lint:fix`) – ESLint: angular-eslint TS + template + a11y rules (`eslint.config.js`)
- `npm run lint:styles` (`lint:styles:fix`) – Stylelint for SCSS/CSS (`.stylelintrc.json`)
- `npm run format` / `format:check` – Prettier (`.prettierrc`, `.prettierignore`)
- `npm run typecheck` – `tsc --noEmit` for app and spec configs
- `npm run check` – everything above in CI order

## Git hooks & CI

- Husky (`.husky/`): **pre-commit** runs lint-staged (eslint/stylelint `--fix` + prettier on staged
  files), **commit-msg** runs commitlint (Conventional Commits: `feat(scope): …`, `fix: …`),
  **pre-push** runs typecheck + `test:ci`.
- `.github/workflows/ci.yml` (PRs to `develop`, pushes to `release-*`, `feature-*`, `hotfix-*`):
  quality (format, lint, stylelint, typecheck) · commitlint · tests (ng test + vitest) · build ·
  `npm audit` (prod deps, high+).

## Mental model

```
engine (pure)  ──frames──▶  StepPlayer (signals)  ──current frame──▶  renderer (ui/*)
   ▲                              ▲                                       │
   └──── store (page scoped) ─────┴─────────── page + VisualizerTemplate ─┘
```

- `shared/player` – `Frame<S>`, `FrameRecorder`, `StepPlayer`.
- `ui/` – `bar-chart`, `array-cells`, `graph-canvas`, `matrix-grid`, `player-controls`, `code-panel`,
  `vars-panel`, `legend`, `segmented-control`, `complexity-badges`.
- `layout/visualizer-template` – page chrome for every visualizer (header from catalog by URL, narration,
  canvas, transport, pseudocode, variables, keyboard shortcuts).
- `data/mocks/catalog.ts` – the single source of truth for categories, topics and routes. Add a topic
  there first, then its route in the feature's `<feature>.routes.ts`, and its lesson in
  `data/mocks/lessons*.ts`.
- Topics are a free-form catalog (no completion ticks or progress UI).

## Adding a visualizer

1. Add the topic to `data/mocks/catalog.ts`.
2. In `features/<feature>/`: model types → engine that returns `Frame<State>[]` (with pseudocode) →
   page-scoped store owning a `StepPlayer` → page using `<visualizer-template>` and a ui renderer.
3. Make its input shareable: bind `[share]` on `<visualizer-template>` and read it back with
   `restoreShared()`; for data structures run every operation through an `OpHistory`
   (`core/services/share-link.ts`). Add a non-default input to `src/app/share-links.spec.ts`, which
   checks that a link restores exactly the same run.
4. Specs for engine (correctness on the final frame), store and page.

Browser title and description come from the catalog (`core/services/topic-title.ts`) – no route `title`.
