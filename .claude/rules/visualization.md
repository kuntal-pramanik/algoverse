---
paths:
  - 'src/app/features/**'
  - 'src/app/shared/**'
  - 'src/app/ui/**'
---

# Visualization engine contract

Every visualization is **a list of immutable frames played by a `StepPlayer`**.

1. **Engine (`features/<f>/services/<f>-engine.ts`)** – pure, synchronous, `@Injectable({ providedIn: 'root' })`.
   Takes an input (array, structure, graph…) and returns `Frame<State>[]` (`shared/player/frame.ts`).
   Each frame carries:
   - `state`: a _fresh_ snapshot (never mutate a previously pushed snapshot),
   - `note`: one human sentence explaining the step (shown in the narration banner),
   - `line`: 0-based index into the algorithm's pseudocode (highlighted in the code panel),
   - `vars`: the live "calculations" (i, j, mid, dist[v], comparisons, swaps, hash(k)…).
     Cap runaway algorithms with `MAX_FRAMES` from `shared/player/frame.ts`.
2. **Store (`features/<f>/state/<f>-store.ts`)** – `@Injectable()` provided on the page
   (`providers: [XStore]`). Owns `readonly player = new StepPlayer<State>()`, the current input/model
   signals and calls the engine. Disposes the player via `DestroyRef`.
   - For data-structure _operations_ (push, insert, delete…) the store updates its model to the final
     state immediately and plays the frames; the canvas renders `player.current()?.state ?? model()`.
3. **Page** – composes `<visualizer-template>` (layout) with ui renderers
   (`bar-chart`, `array-cells`, `graph-canvas`, `matrix-grid`) and feature components.

## Animation rules

- Render elements in a **stable DOM order** (sorted by id) and position them with
  `transform: translate(...)` + CSS transitions. Never reorder DOM nodes to express movement.
- Colours come from the shared visual states (`shared/visual/visual-state.ts`) → CSS classes
  `vs-<state>` defined in `src/styles.css`. Do not hard-code per-feature colours for states.
- Transition durations scale with player speed through the `--vz-dur` CSS variable set by the template.
- Respect `prefers-reduced-motion` (handled globally).

## Teaching & UX rules

- Every run starts with an **intro frame** (`line: -1` is fine) stating the goal and the core idea in
  beginner language, and ends with a **summary frame** (result + cost/counts).
- Every step note says **what** happens and **why**, with the numbers substituted
  (`mid = ⌊(0 + 9) / 2⌋ = 4`, `dist[A] + w = 0 + 7 = 7 < ∞ → update`).
- Every visualizer accepts the user's **own input** (validated, plain-English error text, size limits)
  next to deterministic presets; disable operations that can't run (pop on empty, insert when full).
- `VisualizerTemplate` auto-plays once on load (`[autoplay]="false"` to opt out) – pages must not call
  `player.play()` themselves on init.
- Each catalog topic needs a lesson in `data/mocks/lessons.ts` (enforced by `catalog.spec.ts`).
- Colour states: use `wall` for blocked grid cells, `muted` for faded/irrelevant elements.
