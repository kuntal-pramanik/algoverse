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
- `npm run lint:styles` (`lint:styles:fix`) – Stylelint for SCSS/CSS in `src/` and `e2e/` (`.stylelintrc.json`)
- `npm run format` / `format:check` – Prettier (`.prettierrc`, `.prettierignore`)
- `npm run typecheck` – `tsc --noEmit` for app, spec and e2e configs
- `npm run test:visual` – Playwright: every topic's canvas on its first and last frame at 360 / 486 /
  700 px against local baselines (`e2e/__baselines__/`, git-ignored; the first run writes them).
  `test:visual:update` accepts changes, `test:layout` only checks that no page scrolls sideways (CI).
  `TOPICS=quick,cdn` limits the run; `PW_BASE_URL=http://localhost:4200` reuses a running server.
- `npm run check` – everything above in CI order

## Git hooks & CI

- Husky (`.husky/`): **pre-commit** runs lint-staged (eslint/stylelint `--fix` + prettier on staged
  files), **commit-msg** runs commitlint (Conventional Commits: `feat(scope): …`, `fix: …`),
  **pre-push** runs typecheck + `test:ci`.
- `.github/workflows/ci.yml` (PRs to `develop`, pushes to `release-*`, `feature-*`, `hotfix-*`):
  quality (format, lint, stylelint, typecheck) · commitlint · tests (ng test + vitest) · build ·
  layout (Playwright, every topic at 360 / 486 / 700 px) ·
  `npm audit` (prod deps, high+).

## Mental model

```
engine (pure)  ──frames──▶  StepPlayer (signals)  ──current frame──▶  renderer (ui/*)
   ▲                              ▲                                       │
   └──── store (page scoped) ─────┴─────────── page + VisualizerTemplate ─┘
```

- `shared/player` – `Frame<S>`, `FrameRecorder`, `StepPlayer`, timeline marks (`markers.ts`, derived from
  the `swap` / `found` states, calls and lines of the frames – engines need no extra work).
- `ui/` – `bar-chart`, `array-cells`, `graph-canvas`, `matrix-grid`, `player-controls`, `code-panel`,
  `vars-panel`, `legend`, `scene-view`, `plane-view`, `span-chart`, `segmented-control`, `complexity-badges`.
- `layout/scenario-page` – one page for every topic that is described by a `Scenario` (see below).
  `compareScenario()` (`compare.ts`) builds a side-by-side race out of any two runs.
- `layout/practice-page` – "you are the algorithm" tasks (`PracticeScenario`: question, answer, solution).
- `layout/sandbox-page` – learner code (`SandboxScenario`); it runs through `CodeRunner` in a Web Worker.
  `shared/sandbox/lab-exec.ts` is sent there as source text: no imports and no object spread inside it.
- `layout/topic-menu` – the "More" menu: saved inputs, PNG / SVG / GIF export, presentation mode.
- `features/guide` – problem patterns (`/patterns`, data in `data/mocks/patterns.ts`); not a catalog topic.
- `layout/visualizer-template` – page chrome for every visualizer (header from catalog by URL, narration,
  canvas, transport, pseudocode, variables, keyboard shortcuts).
- `data/mocks/catalog.ts` – the single source of truth for categories, topics and routes. Add a topic
  there first, then its route in the feature's `<feature>.routes.ts`, and its lesson in
  `data/mocks/lessons*.ts`.
- Home cards draw a small preview: `data/mocks/thumbs.ts` picks the kind (category default or per topic).
- Viewing aids are classes on `<html>` set by `ThemeService` (and the boot script in `index.html`):
  `light`, `high-contrast`, `color-safe`. Colour only through the tokens and `vs-*` states.
- Topics are a free-form catalog (no completion ticks or progress UI). Practice and Predict keep no score.
- `core/services/library.ts` keeps favourites, notes and saved inputs (localStorage only).
- Offline: `ngsw-config.json` + `@angular/service-worker`, production builds only. Fonts come from
  `@fontsource-variable/*`; never add a request to another site.

## Adding a visualizer

Two ways; prefer the first for a new stand-alone topic.

**A. Scenario (one file, no page)** – for topics that fit a small form or a few operation buttons:

1. Add the topic to `data/mocks/catalog.ts` and its lesson to `data/mocks/lessons/`.
2. Write `features/<feature>/scenarios/<topic>.ts` (races, practice tasks and sandboxes work the same way, with
   their own page in step 3): a `Scenario` (`layout/scenario-page/scenario.ts`) with
   fields, legend, pseudocode and a pure `run()` (algorithm) or `create()` (data structure with
   operations). Draw with `SceneTracer` and the panel helpers in `ui/scene-view/scene.ts`; read input with
   `shared/input/parse.ts` (throws `InputError`, shown next to the form).
3. Route it in `<feature>.routes.ts` before any `:param` route: `loadComponent: scenarioPage` plus
   `resolve: { scenario: () => import('./scenarios/<topic>').then((m) => m.X) }`.
4. Add correctness checks to the folder's `scenarios.spec.ts`. Sharing, examples, errors and frame rules
   come for free (`src/app/scenarios.spec.ts` checks every scenario).

**B. Own page** – when it needs its own controls or renderer, or belongs to an existing engine:

1. Add the topic to `data/mocks/catalog.ts`.
2. In `features/<feature>/`: model types → engine that returns `Frame<State>[]` (with pseudocode) →
   page-scoped store owning a `StepPlayer` → page using `<visualizer-template>` and a ui renderer.
3. Make its input shareable: bind `[share]` on `<visualizer-template>` and read it back with
   `restoreShared()`; for data structures run every operation through an `OpHistory`
   (`core/services/share-link.ts`). Add a non-default input to `src/app/share-links.spec.ts`, which
   checks that a link restores exactly the same run.
4. Specs for engine (correctness on the final frame), store and page.

Browser title and description come from the catalog (`core/services/topic-title.ts`) – no route `title`.
