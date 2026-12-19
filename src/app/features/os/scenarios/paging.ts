import { ScenarioField } from '../../../layout/scenario-page/scenario';
import { parseInts } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

export type PagePolicy = 'fifo' | 'lru' | 'optimal' | 'clock';

export const PAGE_POLICIES: readonly { readonly id: PagePolicy; readonly label: string }[] = [
  { id: 'fifo', label: 'FIFO' },
  { id: 'lru', label: 'LRU' },
  { id: 'optimal', label: 'Optimal' },
  { id: 'clock', label: 'Clock' },
];

export const refsField = (value: string): ScenarioField => ({
  id: 'refs',
  label: 'Page requests',
  kind: 'text',
  default: value,
});

export const parseRefs = (text: string | undefined): number[] =>
  parseInts(text, { what: 'page requests', maxCount: 20, lo: 0, hi: 99 });

export const randomRefs = (rand: () => number): string =>
  Array.from({ length: randomInt(rand, 10, 16) }, () => randomInt(rand, 1, 6)).join(', ');

/** One page frame of memory. */
interface Slot {
  page: number | null;
  loaded: number;
  used: number;
  /** "Used recently" mark of the clock. */
  bit: 0 | 1;
}

/** What is in memory after each request, and which requests were faults. */
export interface PagingRun {
  readonly faults: readonly boolean[];
  readonly memory: readonly (readonly (number | null)[])[];
}

type Event =
  | { readonly kind: 'hit' | 'free'; readonly slot: number; readonly old?: undefined }
  | { readonly kind: 'spare'; readonly slot: number }
  | { readonly kind: 'victim'; readonly slot: number; readonly old: number };

/** Runs a replacement strategy; `see` is called at every decision, before and after it is done. */
export function runPaging(
  refs: readonly number[],
  size: number,
  policy: PagePolicy,
  see: (i: number, e: Event, slots: readonly Slot[], hand: number, done: boolean) => void = () =>
    undefined,
): PagingRun {
  const slots: Slot[] = Array.from({ length: size }, () => ({
    page: null,
    loaded: -1,
    used: -1,
    bit: 0,
  }));
  const faults: boolean[] = [];
  const memory: (number | null)[][] = [];
  let hand = 0;
  refs.forEach((page, i) => {
    let at = slots.findIndex((s) => s.page === page);
    const hit = at >= 0;
    if (hit) {
      slots[at].used = i;
      slots[at].bit = 1;
      see(i, { kind: 'hit', slot: at }, slots, hand, true);
    } else {
      at = slots.findIndex((s) => s.page === null);
      let event: Event = { kind: 'free', slot: at };
      if (at < 0) {
        if (policy === 'clock') {
          while (slots[hand].bit) {
            slots[hand].bit = 0;
            see(i, { kind: 'spare', slot: hand }, slots, hand, true);
            hand = (hand + 1) % size;
          }
          at = hand;
        } else {
          const keep = (s: Slot) =>
            policy === 'fifo' ? s.loaded : policy === 'lru' ? s.used : -nextUse(refs, i, s.page!);
          at = slots.reduce((best, s, k) => (keep(s) < keep(slots[best]) ? k : best), 0);
        }
        event = { kind: 'victim', slot: at, old: slots[at].page! };
      }
      see(i, event, slots, hand, false);
      slots[at] = { page, loaded: i, used: i, bit: 1 };
      if (policy === 'clock') hand = (at + 1) % size;
      see(i, event, slots, hand, true);
    }
    faults.push(!hit);
    memory.push(slots.map((s) => s.page));
  });
  return { faults, memory };
}

/** Index of the next request for `page` after `i`; Infinity when there is none. */
function nextUse(refs: readonly number[], i: number, page: number): number {
  const at = refs.indexOf(page, i + 1);
  return at < 0 ? Infinity : at;
}

export const countFaults = (refs: readonly number[], size: number, policy: PagePolicy): number =>
  runPaging(refs, size, policy).faults.filter(Boolean).length;

const CODE: Record<PagePolicy, readonly string[]> = {
  fifo: [
    'for each requested page p',
    '  if p is in memory: hit',
    '  else if a frame is free: load p there',
    '  else: victim ← page that was loaded first',
    '        replace victim by p',
    'return number of faults',
  ],
  lru: [
    'for each requested page p',
    '  if p is in memory: hit; lastUse[p] ← now',
    '  else if a frame is free: load p there',
    '  else: victim ← page with the oldest last use',
    '        replace victim by p',
    'return number of faults',
  ],
  optimal: [
    'for each requested page p',
    '  if p is in memory: hit',
    '  else if a frame is free: load p there',
    '  else: victim ← page whose next use is farthest away',
    '        replace victim by p',
    'return number of faults',
  ],
  clock: [
    'for each requested page p',
    '  if p is in memory: hit; bit[p] ← 1',
    '  else if a frame is free: load p there',
    '  else: while bit at hand = 1: bit ← 0; move hand',
    '        replace page at hand by p; bit ← 1; move hand',
    'return number of faults',
  ],
};
export const pagingCode = (p: PagePolicy): readonly string[] => CODE[p];

const IDEA: Record<PagePolicy, string> = {
  fifo: 'FIFO throws out the page that has been in memory for the longest time.',
  lru: 'LRU throws out the page that was not used for the longest time, hoping that the past tells us the future.',
  optimal:
    'The optimal strategy throws out the page that is needed again latest. It must know the future, so it only serves as a yardstick.',
  clock:
    'The clock is a cheap version of LRU: a hand goes round, and a page that was used since the last visit gets a second chance.',
};

/** The full story of one strategy, for the topic page. */
export function pagingFrames(
  refs: readonly number[],
  size: number,
  policy: PagePolicy,
): Frame<Scene>[] {
  const done: { readonly fault: boolean; readonly pages: readonly (number | null)[] }[] = [];
  let now = -1;
  let slots: readonly Slot[] = Array.from({ length: size }, () => ({
    page: null,
    loaded: -1,
    used: -1,
    bit: 0 as const,
  }));
  let mark: { readonly slot: number; readonly state: VisualState } | null = null;
  let hand = 0;
  const faults = () => done.filter((d) => d.fault).length;
  const caption = (s: Slot): string => {
    if (s.page === null) return 'free';
    if (policy === 'fifo') return `in at ${s.loaded + 1}`;
    if (policy === 'lru') return `used ${s.used + 1}`;
    if (policy === 'clock') return `bit ${s.bit}`;
    const next = nextUse(refs, now, s.page);
    return next === Infinity ? 'never' : `next ${next + 1}`;
  };
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'request', value: now < 0 ? '–' : `${now + 1} of ${refs.length}` },
      { label: 'faults', value: faults() },
      { label: 'hits', value: done.length - faults() },
    ],
    panels: [
      {
        kind: 'cells',
        label: `memory – ${plural(size, 'frame')}`,
        size: 60,
        cells: slots.map((s, i) => ({
          id: i,
          value: s.page ?? '',
          state: mark?.slot === i ? mark.state : 'default',
          caption: caption(s),
        })),
        pointers: policy === 'clock' ? [{ index: hand, label: 'hand', tone: 'pivot' }] : [],
      },
      matrixPanel(
        'memory after each request',
        [
          ...Array.from({ length: size }, (_, f) => refs.map((_, i) => done[i]?.pages[f] ?? '')),
          refs.map((_, i) => (done[i] ? (done[i].fault ? '✗' : '✓') : '')),
        ],
        (r, c) => {
          if (!done[c]) return c === now ? 'active' : undefined;
          if (r === size) return done[c].fault ? 'removed' : 'found';
          return done[c].pages[r] === refs[c] ? (done[c].fault ? 'new' : 'found') : undefined;
        },
        {
          rows: [...Array.from({ length: size }, (_, f) => `F${f + 1}`), 'hit?'],
          cols: refs.map(String),
          cellSize: 34,
        },
      ),
    ],
  }));
  const vars = () => ({
    page: now < 0 ? '–' : refs[now],
    faults: faults(),
    hits: done.length - faults(),
  });
  t.snap(
    `Goal: answer ${plural(refs.length, 'page request')} with only ${plural(size, 'frame')} of memory and as few page faults as possible. A page that is not in memory must be fetched from the slow disk. ${IDEA[policy]}`,
    -1,
    vars(),
  );
  const run = runPaging(refs, size, policy, (i, e, state, at, ready) => {
    now = i;
    slots = state.map((s) => ({ ...s }));
    hand = at;
    const page = refs[i];
    const save = (fault: boolean) => done.push({ fault, pages: slots.map((s) => s.page) });
    if (e.kind === 'hit') {
      mark = { slot: e.slot, state: 'found' };
      save(false);
      t.snap(
        `Page ${page} is already in frame ${e.slot + 1}: a hit.${policy === 'fifo' ? ' FIFO does not care; the order of leaving stays the same.' : policy === 'clock' ? ' Its bit becomes 1.' : policy === 'lru' ? ' It is now the most recently used page.' : ''}`,
        1,
        vars(),
      );
    } else if (e.kind === 'spare') {
      mark = { slot: e.slot, state: 'compare' };
      t.snap(
        `Page ${page} is missing. The hand points at page ${slots[e.slot].page}, which was used recently: set its bit to 0, give it a second chance and move on.`,
        3,
        vars(),
      );
    } else if (!ready) {
      if (e.kind === 'free') return;
      mark = { slot: e.slot, state: 'removed' };
      const all = slots.map((s) => `page ${s.page}: ${caption(s)}`).join(', ');
      t.snap(
        policy === 'clock'
          ? `The hand points at page ${e.old} with bit 0: it was not used since the last visit, so it has to go.`
          : `Page ${page} is missing and memory is full. Page ${e.old} has to go: ${
              policy === 'fifo'
                ? 'it came in first'
                : policy === 'lru'
                  ? 'its last use is the oldest'
                  : 'its next use is farthest away, or it is never used again'
            } (${all}).`,
        3,
        vars(),
      );
    } else {
      mark = { slot: e.slot, state: 'new' };
      save(true);
      t.snap(
        e.kind === 'free'
          ? `Page ${page} is missing: a page fault. Frame ${e.slot + 1} is free, so it is loaded there.`
          : `Page ${page} is loaded from disk into frame ${e.slot + 1}. That is fault number ${faults()}.`,
        e.kind === 'free' ? 2 : 4,
        vars(),
      );
    }
  });
  mark = null;
  const total = run.faults.filter(Boolean).length;
  const others = PAGE_POLICIES.filter((p) => p.id !== policy)
    .map((p) => `${p.label} ${countFaults(refs, size, p.id)}`)
    .join(', ');
  return t.finish(
    `${plural(total, 'page fault')} and ${plural(refs.length - total, 'hit')} for ${plural(refs.length, 'request')}. With the same requests and memory the other strategies have: ${others} faults. Nobody can do better than the optimal strategy.`,
    5,
    { faults: total, hits: refs.length - total },
  );
}
