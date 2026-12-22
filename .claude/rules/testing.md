---
paths:
  - 'src/**/*.spec.ts'
---

# Testing

- Runner: Vitest, two ways – `ng test` (`@angular/build:unit-test`) and `npx vitest run`
  (`vitest.config.mts`, Analog plugin, zoneless TestBed in `vitest.setup.ts`). Every spec must pass
  under **both**; CI runs both. Globals enabled (`describe/it/expect/vi`).
- Don't import from `vitest` explicitly and don't rely on CLI-only behaviour (e.g. auto TestBed init).
- Run one area: `npx ng test --watch=false --include="src/app/features/sorting/**/*.spec.ts"`.
- Every component, page, engine, store and ui component ships a `.spec.ts` next to it.
- Engine specs assert algorithm **correctness on the final frame** (sorted output, found index,
  shortest distances…) plus frame invariants (non-empty notes, line within pseudocode bounds).
- Store specs assert signal transitions; use `TestBed.inject` with the store provided explicitly.
- Component specs use `TestBed.createComponent`, set inputs with `fixture.componentRef.setInput()`,
  and `await fixture.whenStable()`.
- Never rely on timers in specs: drive `StepPlayer` with `next()` / `seek()` / `last()`.

## Visual and layout tests (Playwright, `e2e/`)

- `e2e/topics.e2e.ts` opens every catalog topic at 360, 486 and 700 px, presses Home and End, and
  checks that the page never scrolls sideways, then compares the canvas with its baseline.
- Baselines are per machine (`e2e/__baselines__/`, git-ignored): run `npm run test:visual` on a good
  state first, then again after a change. Accept intended changes with `npm run test:visual:update`.
- Keep the first and last frame deterministic (seeded data, no clock on the canvas); floating chrome
  is hidden while shooting by `e2e/screenshot.css`. CI runs only `npm run test:layout`.
