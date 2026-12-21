# Architecture & folder structure

This is a **frontend-only** Angular 22 app (SSR/prerender enabled, Tailwind v4, SCSS component styles).
There is **no backend**: every dataset, preset and catalog entry lives in `src/app/data/mocks/`.

## Folder layout (mandatory)

```
src/app/
  core/                 application-wide services, guards, directives and pipes (singletons, providedIn: 'root')
  data/
    models/             shared DTOs (catalog/topic contracts – the "API" shape)
    mocks/              deterministic mock data (catalog, presets, sample graphs…)
  features/<feature>/
    pages/<page>/       <page>.ts | .html | .scss | .spec.ts
    components/<name>/  <name>.ts | .html | .scss | .spec.ts
    scenarios/          topics shown by layout/{scenario,practice,sandbox}-page: fields + pure engine in one file
    services/           feature engine/API service (pure frame generators) + spec
    state/              feature signal store + spec
    models/             feature view-models and UI types only
    <feature>.routes.ts
  layout/<part>/        shell, navigation, overlays and page templates
  shared/               cross-layer helpers and ports (player, frame types, geometry, random)
  ui/<component>/       reusable, presentational design-system components + spec
```

## Dependency direction

`features → layout → ui → shared` and `features → core → data`.

- `ui/*` components are **presentational only**: inputs in, outputs out. No routing, no stores, no feature imports.
- `shared/*` must not import from `features`, `layout`, `core` or `ui`.
- A feature never imports from another feature. Promote shared code to `shared/` or `ui/` instead.
- `data/models` holds contracts; `features/<f>/models` holds view-models only.

## Routing

- Every feature exposes `<feature>.routes.ts` exporting `export default [...] satisfies Routes` and is
  lazy-loaded from `app.routes.ts` with `loadChildren`.
- Route paths must match the `route` field of the topic in `data/mocks/catalog.ts` (the sidebar,
  home page and command palette are driven by that catalog).
- Route params are bound with `withComponentInputBinding()` → use `input()` in pages.

## Navigation model

- Topics are a **free-form catalog**, not a course: users can open any topic at any time. Never add
  completion ticks, progress bars or "step N of the path" UI.
- `CATEGORIES` order in `data/mocks/catalog.ts` only groups topics (sidebar, home explorer, Previous /
  Next topic links via `CatalogService.path()`).
- `core/services/progress.ts` remembers opened topics privately (localStorage): the lesson panel starts
  collapsed on a repeat visit, and the search overlay lists the last few under "Recently opened". Never
  turn it into progress UI.
- `core/services/library.ts` holds what the learner chose to keep (favourites, notes, saved inputs). It is
  empty while prerendering and loaded in `App` after the first render.
