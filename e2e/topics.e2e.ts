import { expect, Page, test } from '@playwright/test';
import { join } from 'node:path';
import { TOPICS } from '../src/app/data/mocks/catalog';

/**
 * Every catalog topic, at every width of the config (360, 486, 700 px):
 *
 * 1. Layout: the page never scrolls sideways (wide drawings must scroll inside their canvas).
 * 2. Visual: the canvas at the first and at the last frame matches its baseline.
 *
 * `--ignore-snapshots` (`npm run test:layout`, CI) skips the screenshot comparisons; there are no
 * baselines there. `TOPICS=quick,dijkstra` (ids or route parts) runs just those topics.
 */
/** Hides floating chrome while a screenshot is taken. */
const SHOT_CSS = join(__dirname, 'screenshot.css');
const only = (process.env['TOPICS'] ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const topics = only.length
  ? TOPICS.filter((t) => only.some((o) => t.id === o || t.route.includes(o)))
  : TOPICS;

/**
 * The player's `step / total`, once it has a run (undefined without a player or without a run –
 * data-structure pages start empty until an operation is played).
 */
async function stepCount(page: Page): Promise<{ step: number; total: number } | undefined> {
  const count = page.locator('.step-count').first();
  if (!(await count.count())) return undefined;
  const read = async () => {
    const m = /(\d+)\s*\/\s*(\d+)/.exec((await count.textContent()) ?? '');
    return m ? { step: Number(m[1]), total: Number(m[2]) } : undefined;
  };
  // the run is built right after the page appears; give it a moment
  await expect
    .poll(async () => (await read())?.total ?? 0, { timeout: 3_000 })
    .toBeGreaterThan(0)
    .catch(() => undefined);
  const now = await read();
  return now?.total ? now : undefined;
}

/** Presses a key and waits for the step counter to show the first / last step. */
async function goTo(page: Page, key: 'Home' | 'End'): Promise<void> {
  await page.locator('body').press(key);
  await expect(page.locator('.step-count').first()).toHaveText(
    key === 'Home' ? /^\s*1\s*\// : /^\s*(\d+)\s*\/\s*\1\s*$/,
  );
}

/** Pixels the page is wider than the window (0 when nothing sticks out). */
async function sideOverflow(page: Page): Promise<{ px: number; culprits: string[] }> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const px = document.documentElement.scrollWidth - width;
    const culprits: string[] = [];
    if (px > 1) {
      // the outermost elements that reach past the right edge, to say what broke
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        const r = el.getBoundingClientRect();
        if (r.right <= width + 1 || r.width === 0) continue;
        const parent = el.parentElement?.getBoundingClientRect();
        if (parent && parent.right > width + 1) continue;
        const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
        culprits.push(
          `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} (right ${Math.round(r.right)})`,
        );
        if (culprits.length >= 5) break;
      }
    }
    return { px: Math.max(0, px), culprits };
  });
}

async function canvasShot(page: Page, name: string): Promise<void> {
  const canvas = page.locator('visualizer-template .canvas').first();
  const target = (await canvas.count()) ? canvas : page.locator('main');
  await expect(target).toHaveScreenshot(`${name}.png`, { stylePath: SHOT_CSS });
}

for (const topic of topics) {
  test(`${topic.id} · ${topic.route}`, async ({ page }) => {
    await page.goto(`/${topic.route}`);
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    // stop the auto-play on the first frame (pages without a run have just this one state)
    const counted = await stepCount(page);
    if (counted) await goTo(page, 'Home');

    const first = await sideOverflow(page);
    expect
      .soft(first.px, `page scrolls sideways on the first frame: ${first.culprits.join(', ')}`)
      .toBeLessThanOrEqual(1);
    await canvasShot(page, `${topic.id}-first`);

    if (counted && counted.total > 1) {
      await goTo(page, 'End');
      const last = await sideOverflow(page);
      expect
        .soft(last.px, `page scrolls sideways on the last frame: ${last.culprits.join(', ')}`)
        .toBeLessThanOrEqual(1);
      await canvasShot(page, `${topic.id}-last`);
    }
  });
}
