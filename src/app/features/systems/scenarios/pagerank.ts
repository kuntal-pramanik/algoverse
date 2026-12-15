import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { circleLayout } from '../../../shared/geometry/tree-layout';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { SceneTracer, graphPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

const MAX_ROUNDS = 30;
const EPS = 0.001;

export function parseLinks(text: string | undefined): {
  pages: string[];
  links: [number, number][];
} {
  const parts = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) throw new InputError('Enter some links, e.g. A>B, B>C, C>A.');
  if (parts.length > 24) throw new InputError('Please use at most 24 links.');
  const pairs = parts.map((p) => {
    const m = /^([a-z0-9]{1,2})>([a-z0-9]{1,2})$/i.exec(p);
    if (!m) throw new InputError(`"${p}" is not a link. Write from>to, e.g. A>B.`);
    if (m[1].toUpperCase() === m[2].toUpperCase())
      throw new InputError(`${m[1].toUpperCase()} links to itself – leave such links out.`);
    return [m[1].toUpperCase(), m[2].toUpperCase()] as const;
  });
  const pages = [...new Set(pairs.flat())].sort();
  if (pages.length > 8) throw new InputError('Please use at most 8 pages.');
  const seen = new Set<string>();
  const links: [number, number][] = [];
  for (const [a, b] of pairs)
    if (!seen.has(`${a}>${b}`)) {
      seen.add(`${a}>${b}`);
      links.push([pages.indexOf(a), pages.indexOf(b)]);
    }
  return { pages, links };
}

export const PAGERANK: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'pagerank',
  legend: [
    { state: 'active', label: 'Page being updated' },
    { state: 'compare', label: 'Pages linking to it' },
    { state: 'frontier', label: 'Links followed' },
    { state: 'found', label: 'Top page' },
  ],
  fields: [
    {
      id: 'links',
      label: 'Links (from>to)',
      kind: 'text',
      default: 'A>B, A>C, B>C, C>A, D>C, D>B, E>C, E>D',
    },
    { id: 'damping', label: 'Damping (%)', kind: 'number', default: '85', min: 0, max: 95 },
  ],
  examples: [{ label: 'A dead end', values: { links: 'A>B, B>C, A>C, D>A' } }],
  code: () => [
    'rank[p] ← 1 / N for every page',
    'repeat until the ranks hardly change',
    '  base ← (1 − d) / N + d · (rank of pages without links) / N',
    '  for each page p',
    '    new[p] ← base + d · Σ rank[q] / links(q) for q → p',
    '  rank ← new',
    'sort the pages by rank',
  ],
  random: (rand) => {
    const n = randomInt(rand, 4, 6);
    const out = new Set<string>();
    for (let i = 0; i < n * 2; i++) {
      const a = randomInt(rand, 0, n - 1);
      const b = (a + randomInt(rand, 1, n - 1)) % n;
      out.add(`${String.fromCharCode(65 + a)}>${String.fromCharCode(65 + b)}`);
    }
    return { links: [...out].join(', ') };
  },
  run: (v) => {
    const { pages, links } = parseLinks(v['links']);
    const d = parseOneInt(v['damping'], 'the damping', 0, 95) / 100;
    const n = pages.length;
    const outDeg = pages.map((_, i) => links.filter(([a]) => a === i).length);
    const into = pages.map((_, i) => links.filter(([, b]) => b === i).map(([a]) => a));
    let rank = pages.map(() => 1 / n);
    let next: (number | null)[] = pages.map(() => null);
    let focus = -1;
    let best = -1;
    let round = 0;
    const at = circleLayout(n, 190, 160, 130);
    const f = (x: number) => x.toFixed(3);
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'round', value: round },
        { label: 'd', value: d },
      ],
      panels: [
        graphPanel(
          'web pages (below: current rank)',
          pages.map((p, i) => ({
            id: p,
            ...at[i],
            label: p,
            sub: f(rank[i]),
            state:
              i === best
                ? 'found'
                : i === focus
                  ? 'active'
                  : focus >= 0 && into[focus].includes(i)
                    ? 'compare'
                    : 'default',
          })),
          links.map(([a, b]) => ({
            id: `${pages[a]}>${pages[b]}`,
            from: pages[a],
            to: pages[b],
            directed: true,
            curve: links.some(([x, y]) => x === b && y === a) ? 22 : 0,
            state: b === focus ? 'frontier' : 'default',
          })),
        ),
        matrixPanel(
          'ranks',
          [rank.map(f), next.map((x) => (x === null ? '' : f(x)))],
          (r, c) => (c === best ? 'found' : c === focus ? (r ? 'active' : undefined) : undefined),
          { rows: ['old', 'new'], cols: pages, cellSize: 58 },
        ),
      ],
    }));
    t.snap(
      `Goal: rank ${n} pages by importance. A page is important if important pages link to it. Think of a visitor who follows a random link with probability ${d} and otherwise jumps to any page: the rank is the share of time spent on each page.`,
      -1,
      { pages: n, links: links.length },
    );
    t.snap(`Start fair: every page gets 1 / ${n} = ${f(1 / n)}.`, 0);
    let change = 1;
    while (change > EPS && round < MAX_ROUNDS) {
      round++;
      const dangling = rank.reduce((s, r, i) => s + (outDeg[i] ? 0 : r), 0);
      const base = (1 - d) / n + (d * dangling) / n;
      next = pages.map(() => null);
      const detail = round <= 2;
      if (detail)
        t.snap(
          `Round ${round}: random jumps give every page (1 − ${d}) / ${n} = ${f((1 - d) / n)}${dangling ? `. Pages without links share their rank ${f(dangling)} with everyone, which makes the base ${f(base)}` : ''}.`,
          2,
          { round, base: f(base) },
        );
      const fresh = pages.map(
        (_, p) => base + d * into[p].reduce((s, q) => s + rank[q] / outDeg[q], 0),
      );
      if (detail)
        fresh.forEach((x, p) => {
          focus = p;
          next = next.map((y, i) => (i === p ? x : y));
          t.snap(
            into[p].length
              ? `${pages[p]} receives ${into[p].map((q) => `${f(rank[q])}/${outDeg[q]} from ${pages[q]}`).join(', ')}: new rank = ${f(base)} + ${d} · ${f(into[p].reduce((s, q) => s + rank[q] / outDeg[q], 0))} = ${f(x)}.`
              : `Nobody links to ${pages[p]}: it only gets the base ${f(base)}.`,
            4,
            { page: pages[p], rank: f(x) },
          );
        });
      focus = -1;
      change = fresh.reduce((s, x, i) => s + Math.abs(x - rank[i]), 0);
      rank = fresh;
      next = pages.map(() => null);
      t.snap(
        `Round ${round} done. All ranks together changed by ${change.toFixed(4)}${change > EPS ? ` > ${EPS}: go on` : ` ≤ ${EPS}: stable`}.`,
        5,
        { round, change: change.toFixed(4) },
      );
    }
    const order = pages.map((_, i) => i).sort((a, b) => rank[b] - rank[a] || a - b);
    best = order[0];
    return t.finish(
      `After ${plural(round, 'round')} the order is ${order.map((i) => `${pages[i]} (${f(rank[i])})`).join(', ')}. The ranks always add up to 1.`,
      6,
      {
        order: order.map((i) => pages[i]).join(''),
        sum: f(rank.reduce((a, b) => a + b, 0)),
        rounds: round,
      },
    );
  },
};
