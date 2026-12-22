# Visual and layout tests

Playwright opens every topic of `src/app/data/mocks/catalog.ts` at **360, 486 and 700 px** wide
(the widths the styling rules ask for) and, on its **first and last frame**:

1. checks that the page never scrolls sideways (wide drawings must scroll inside their canvas) –
   a failure names the elements that stick out;
2. compares a screenshot of the canvas with its baseline.

| Command                                  | What it does                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `npm run test:visual`                    | Layout checks + screenshot comparisons (missing baselines are written) |
| `npm run test:visual:update`             | Accept the current look as the new baselines                           |
| `npm run test:layout`                    | Layout checks only, no screenshots (what CI runs)                      |
| `npx playwright show-report e2e/.report` | Open the last report with the image diffs                              |

Options (environment variables):

- `TOPICS=quick,cdn` – only topics whose id or route matches.
- `PW_BASE_URL=http://localhost:4200` – use a server that is already running (`npm start`) instead
  of building and starting the production server on port 4400.
- `--project=w360` – one width only.

## Workflow

Baselines depend on the machine (fonts, GPU anti-aliasing), so they are **not committed**
(`e2e/__baselines__/` is git-ignored). Before a change, run `npm run test:visual` on a good state to
write them; after the change, run it again: every topic whose canvas moved shows up with a diff in
the report. If the change was intended, run `npm run test:visual:update`.

Floating chrome (top bar, docked player) is hidden while a screenshot is taken (`screenshot.css`);
motion is off (`reducedMotion`), and so is the service worker.
