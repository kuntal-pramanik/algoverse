import { SandboxScenario, endedEarly } from '../../../layout/sandbox-page/sandbox';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';

const read = (v: Readonly<Record<string, string>>) => ({
  list: parseInts(v['values'], { maxCount: 24, lo: 0, hi: 999 }).sort((a, b) => a - b),
  target: parseOneInt(v['target'], 'the number to look for', 0, 999),
});

export const SEARCH_SANDBOX: SandboxScenario = {
  kind: 'sandbox',
  topicId: 'search-sandbox',
  legend: [
    { state: 'compare', label: 'peek(i)' },
    { state: 'visited', label: 'Already seen' },
    { state: 'found', label: 'Right answer' },
    { state: 'removed', label: 'Wrong answer' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Hidden list (sorted for you)',
      kind: 'text',
      default: '3, 8, 12, 19, 25, 31, 42, 50, 57, 63, 70, 88',
    },
    { id: 'target', label: 'Look for', kind: 'number', default: '57', min: 0, max: 999 },
  ],
  tools: [
    { call: 'n', text: 'is the number of values; positions run from 0 to n − 1.' },
    { call: 'target', text: 'is the number to find.' },
    { call: 'peek(i)', text: 'returns the value at position i – the only way to see the list.' },
    { call: 'return', text: 'the position of the target, or −1 if it is not there.' },
  ],
  signature: () => 'function search(n, target, peek) {',
  starters: [
    {
      id: 'linear',
      label: 'Linear search',
      code: `// Look at every position, one after the other.
for (let i = 0; i < n; i++) {
  if (peek(i) === target) return i;
}
return -1;`,
    },
    {
      id: 'binary',
      label: 'Binary search',
      code: `// The list is sorted: halve the range with every look.
let lo = 0, hi = n - 1;
while (lo <= hi) {
  const mid = Math.floor((lo + hi) / 2);
  const value = peek(mid);
  if (value === target) return mid;
  if (value < target) lo = mid + 1;
  else hi = mid - 1;
}
return -1;`,
    },
    {
      id: 'bug',
      label: 'Find the bug',
      code: `// This binary search misses some numbers – can you see why?
let lo = 0, hi = n - 1;
while (lo < hi) {
  const mid = Math.floor((lo + hi) / 2);
  const value = peek(mid);
  if (value === target) return mid;
  if (value < target) lo = mid + 1;
  else hi = mid - 1;
}
return -1;`,
    },
  ],
  random: (rand) => {
    const set = new Set<number>();
    while (set.size < 14) set.add(randomInt(rand, 1, 99));
    const values = [...set];
    return { values: values.join(', '), target: String(values[randomInt(rand, 0, 13)]) };
  },
  prepare: (v) => {
    const { list, target } = read(v);
    return {
      tool: 'search',
      params: ['n', 'target', 'peek'],
      values: { n: list.length, target },
      list,
    };
  },
  frames: (v, result) => {
    const { list, target } = read(v);
    const seen = new Set<number>();
    let at = -1;
    let end: { i: number; ok: boolean } | null = null;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'target', value: target },
        { label: 'looks', value: looks },
      ],
      panels: [
        cellsPanel(
          'the list, as far as your code has seen it',
          list.map((x, i) => (seen.has(i) || end ? x : '?')),
          Object.fromEntries(
            list.map((_, i) => [
              i,
              end?.i === i
                ? end.ok
                  ? 'found'
                  : 'removed'
                : i === at
                  ? 'compare'
                  : seen.has(i)
                    ? 'visited'
                    : undefined,
            ]),
          ),
        ),
      ],
    }));
    let looks = 0;
    t.snap(
      `Goal: find ${target} among ${list.length} hidden numbers. Every peek(i) your code makes turns one card over.`,
    );
    for (const op of result.ops) {
      at = op.args[0] as number;
      const again = seen.has(at);
      seen.add(at);
      looks++;
      const value = list[at];
      t.snap(
        `peek(${at}) → ${value}${value === target ? ': that is the target!' : value < target ? `, smaller than ${target}.` : `, larger than ${target}.`}${again ? ' You have already looked here.' : ''}`,
        -1,
        { position: at, value },
      );
    }
    at = -1;
    const early = endedEarly(t, result);
    if (early) return early;
    const where = list.indexOf(target);
    const got = result.returned;
    const ok = where < 0 ? got === -1 : typeof got === 'number' && list[got] === target;
    end = { i: ok ? (got as number) : where, ok };
    const best = Math.ceil(Math.log2(list.length + 1));
    return t.finish(
      ok
        ? `Right! Your code returned ${got}${where < 0 ? ` – ${target} is not in the list` : ''}, after ${plural(looks, 'look')}. ${looks > best ? `Halving the range would need at most ${best}.` : 'That is as good as it gets in general.'}`
        : where < 0
          ? `Not quite: ${target} is not in the list, so the answer should be −1, but your code returned ${got ?? 'nothing'}.`
          : `Not quite: ${target} is at position ${where}, but your code returned ${got ?? 'nothing'}. Step back and see where it went wrong.`,
      -1,
      { returned: got, expected: where, looks },
    );
  },
};
