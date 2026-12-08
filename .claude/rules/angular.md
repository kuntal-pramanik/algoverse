---
paths:
  - 'src/**/*.ts'
  - 'src/**/*.html'
---

# Angular conventions

- Standalone components only (no NgModules). Do not write `standalone: true` (it is the default).
- File naming has **no type suffix**: `sorting.ts`, `sorting.html`, `sorting.scss`, `sorting.spec.ts`.
  Class names carry the role: `SortingPage`, `BarChart`, `SortingStore`, `SortingEngine`.
- Selectors have **no prefix** (`bar-chart`, `sorting-page`; `angular.json` prefix is `""`). Never use a
  native HTML tag name as a selector (`select`, `legend`, `header`, `nav`, `dialog`, `label`…) – the
  browser treats it as that element (e.g. a `select` host cannot render its children). Prefer a
  hyphenated name (`dropdown`, `color-legend`). Directive attributes are unprefixed too (`[tooltip]`).
  Always `changeDetection: ChangeDetectionStrategy.OnPush`.
- Use `templateUrl` + `styleUrl` (`.scss`). Keep component SCSS small (budget 6 kB); prefer Tailwind
  utilities in templates and the global tokens in `src/styles.css`.
- Use `inject()` – never constructor parameter injection.
- Use signal APIs: `input()`, `input.required()`, `output()`, `model()`, `computed()`, `signal()`,
  `linkedSignal()`, `effect()` only for side effects that touch the outside world.
- Built-in control flow only: `@if`, `@for (… ; track …)`, `@switch`. Never `*ngIf` / `*ngFor`.
- Use `[class.x]` / `[style.x]` bindings, not `ngClass` / `ngStyle`.
- Use `host: {}` in the decorator instead of `@HostBinding` / `@HostListener`.
- Template-facing members are `protected`; store/service APIs are `readonly`.
- SSR safety: no `window`, `document`, `localStorage`, timers or `Math.random()` at construction time.
  Guard browser-only code with `isPlatformBrowser` / `afterNextRender`. Initial data must be
  deterministic (use `shared/random/seeded-random.ts`) so prerendered HTML hydrates cleanly.
