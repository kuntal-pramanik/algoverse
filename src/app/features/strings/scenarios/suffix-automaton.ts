import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';

const MAX_TEXT = 12;

const CODE = [
  'extend(c): cur ← new state; len(cur) ← len(last) + 1',
  '  p ← last; while p exists and has no c-edge: add p –c→ cur; p ← link(p)',
  '  if no p is left: link(cur) ← root',
  '  else q ← target of p –c→; if len(q) = len(p) + 1: link(cur) ← q',
  '  else: clone ← copy of q (same edges and link), len(clone) ← len(p) + 1',
  '    move p’s c-edges from q to clone, walking up the links; link(q), link(cur) ← clone',
  '  last ← cur',
  'distinct substrings = Σ over states v ≠ root of len(v) − len(link(v))',
  'is s a substring? follow its letters from the root; yes if no edge is missing',
];

export interface SamState {
  len: number;
  link: number;
  next: Map<string, number>;
  /** A clone made while adding the letter at this position. */
  clone: boolean;
}

/** Builds the suffix automaton of `text` (state 0 is the root). */
export function suffixAutomaton(text: string): SamState[] {
  const st: SamState[] = [{ len: 0, link: -1, next: new Map(), clone: false }];
  let last = 0;
  for (const c of text) {
    const cur = st.length;
    st.push({ len: st[last].len + 1, link: 0, next: new Map(), clone: false });
    let p = last;
    while (p !== -1 && !st[p].next.has(c)) {
      st[p].next.set(c, cur);
      p = st[p].link;
    }
    if (p !== -1) {
      const q = st[p].next.get(c)!;
      if (st[p].len + 1 === st[q].len) st[cur].link = q;
      else {
        const cl = st.length;
        st.push({ len: st[p].len + 1, link: st[q].link, next: new Map(st[q].next), clone: true });
        while (p !== -1 && st[p].next.get(c) === q) {
          st[p].next.set(c, cl);
          p = st[p].link;
        }
        st[q].link = cl;
        st[cur].link = cl;
      }
    }
    last = cur;
  }
  return st;
}

/** Σ len(v) − len(link(v)). */
export const distinctSubstrings = (st: readonly SamState[]): number =>
  st.reduce((s, v, i) => (i ? s + v.len - st[v.link].len : s), 0);

/** Walks `s` from the root; the states visited, and whether every letter had an edge. */
export function walk(st: readonly SamState[], s: string): { path: number[]; ok: boolean } {
  const path = [0];
  for (const c of s) {
    const to = st[path[path.length - 1]].next.get(c);
    if (to === undefined) return { path, ok: false };
    path.push(to);
  }
  return { path, ok: true };
}

const LETTERS = /^[a-z]$/;

export const SUFFIX_AUTOMATON: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'suffix-automaton',
  legend: [
    { state: 'new', label: 'New state or edge' },
    { state: 'active', label: 'p: walking up the suffix links' },
    { state: 'swap', label: 'Clone and its moved edges' },
    { state: 'compare', label: 'q: the state reached by c' },
    { state: 'path', label: 'Walk of the query' },
    { state: 'found', label: 'Query found' },
    { state: 'removed', label: 'Missing edge' },
  ],
  fields: [
    { id: 'text', label: 'Text (a–z)', kind: 'text', default: 'abcbc' },
    { id: 'query', label: 'Substring to check', kind: 'text', default: 'cbc' },
  ],
  examples: [
    { label: 'Repeats: clones appear', values: { text: 'abbb', query: 'bb' } },
    { label: 'Not a substring', values: { text: 'banana', query: 'nab' } },
    { label: 'All different letters', values: { text: 'abcd', query: 'bc' } },
  ],
  help: 'Every path from the root (state 0) spells a substring of the text, and every substring has exactly one path. Solid arrows read a letter; dashed arrows are suffix links, which point to the state of a shorter ending. Each new letter adds one state, plus at most one clone.',
  code: () => CODE,
  random: (rand, v) => {
    const alphabet = 'abc'.slice(0, randomInt(rand, 2, 3));
    const text = Array.from(
      { length: randomInt(rand, 3, 9) },
      () => alphabet[randomInt(rand, 0, alphabet.length - 1)],
    ).join('');
    const from = randomInt(rand, 0, text.length - 2);
    const query =
      rand() < 0.6
        ? text.slice(from, from + randomInt(rand, 1, 3))
        : Array.from({ length: 3 }, () => alphabet[randomInt(rand, 0, alphabet.length - 1)]).join(
            '',
          );
    return { ...v, text, query };
  },
  run: (v) => {
    const text = parseText(v['text'], 'text', MAX_TEXT, LETTERS);
    const query = parseText(v['query'], 'substring to check', MAX_TEXT, LETTERS);
    const st: SamState[] = [{ len: 0, link: -1, next: new Map(), clone: false }];
    let last = 0;
    let built = '';
    let nodeMarks = new Map<number, VisualState>();
    let edgeMarks = new Map<string, VisualState>();
    let readLen = 0;

    const draw = () => {
      // columns by len; rows in order of creation
      const rowOf = new Map<number, number>();
      const used = new Map<number, number>();
      st.forEach((s, i) => {
        const r = used.get(s.len) ?? 0;
        used.set(s.len, r + 1);
        rowOf.set(i, r);
      });
      const nodes: GraphNodeDatum[] = st.map((s, i) => ({
        id: i,
        x: 50 + s.len * 100,
        y: 60 + (rowOf.get(i) ?? 0) * 110,
        label: String(i),
        sub: `len ${s.len}`,
        badge: s.clone ? 'clone' : undefined,
        state: nodeMarks.get(i) ?? (i === last ? 'sorted' : 'default'),
      }));
      const grouped = new Map<string, string[]>();
      st.forEach((s, i) =>
        s.next.forEach((to, c) => {
          const id = `${i}>${to}`;
          grouped.set(id, [...(grouped.get(id) ?? []), c]);
        }),
      );
      const edges: GraphEdgeDatum[] = [...grouped].map(([id, cs]) => {
        const [from, to] = id.split('>').map(Number);
        return {
          id,
          from,
          to,
          label: cs.sort().join(','),
          directed: true,
          state: edgeMarks.get(id) ?? 'default',
          curve: grouped.has(`${to}>${from}`) ? 18 : undefined,
        };
      });
      st.forEach((s, i) => {
        if (i === 0 || s.link < 0) return;
        edges.push({
          id: `link ${i}`,
          from: i,
          to: s.link,
          directed: true,
          dashed: true,
          curve: -40,
          state: edgeMarks.get(`link ${i}`) ?? 'muted',
        });
      });
      return graphPanel('automaton (arrows read a letter; dashed = suffix link)', nodes, edges, 20);
    };

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'text read', value: built || '–' },
        { label: 'states', value: st.length },
        { label: 'clones', value: st.filter((s) => s.clone).length },
        { label: 'edges', value: st.reduce((n, s) => n + s.next.size, 0) },
      ],
      panels: [
        draw(),
        cellsPanel(
          'text',
          [...text],
          Object.fromEntries([...text].map((_, i) => [i, i < readLen ? 'sorted' : 'default'])),
        ),
      ],
    }));

    t.snap(
      `Goal: build the smallest machine that recognises every substring of "${text}" – one path from the root per substring. It is built online, one letter at a time, and stays tiny: at most 2n − 1 = ${2 * text.length - 1} states for ${text.length} letters, although "${text}" has up to ${(text.length * (text.length + 1)) / 2} substrings. States group substrings that end at the same places in the text.`,
      -1,
      { n: text.length },
    );

    for (const c of text) {
      built += c;
      readLen++;
      const cur = st.length;
      st.push({ len: st[last].len + 1, link: 0, next: new Map(), clone: false });
      nodeMarks = new Map([[cur, 'new']]);
      edgeMarks = new Map();
      t.snap(
        `Add "${c}" (text so far "${built}"): make state ${cur} for the whole prefix, len = ${st[last].len} + 1 = ${st[cur].len}. Now every suffix of "${built}" must lead to a state.`,
        0,
        { c, cur, len: st[cur].len },
      );
      let p = last;
      const added: number[] = [];
      while (p !== -1 && !st[p].next.has(c)) {
        st[p].next.set(c, cur);
        added.push(p);
        edgeMarks.set(`${p}>${cur}`, 'new');
        nodeMarks.set(p, 'active');
        p = st[p].link;
      }
      if (added.length)
        t.snap(
          `Walk up from the old last state along suffix links: ${added.join(' → ')} ${added.length === 1 ? 'has' : 'have'} no "${c}" edge yet, so each gets "${c}" → ${cur}. These are the old suffixes that become new substrings when followed by "${c}".`,
          1,
          { p: p === -1 ? 'none' : p, edges: added.length },
        );
      if (p === -1) {
        st[cur].link = 0;
        edgeMarks.set(`link ${cur}`, 'new');
        t.snap(
          `The walk passed the root: no shorter suffix had seen "${c}" before, so state ${cur}'s suffix link goes to the root.`,
          2,
          { link: 0 },
        );
      } else {
        const q = st[p].next.get(c)!;
        nodeMarks.set(p, 'active');
        nodeMarks.set(q, 'compare');
        edgeMarks.set(`${p}>${q}`, 'compare');
        if (st[p].len + 1 === st[q].len) {
          st[cur].link = q;
          edgeMarks.set(`link ${cur}`, 'new');
          t.snap(
            `State ${p} already has "${c}" → ${q}, and len(${q}) = ${st[q].len} = len(${p}) + 1: state ${q} stands for exactly that shorter suffix. Link ${cur} → ${q} and stop.`,
            3,
            { p, q, link: q },
          );
        } else {
          const cl = st.length;
          st.push({
            len: st[p].len + 1,
            link: st[q].link,
            next: new Map(st[q].next),
            clone: true,
          });
          nodeMarks.set(cl, 'swap');
          t.snap(
            `State ${p} has "${c}" → ${q}, but len(${q}) = ${st[q].len} ≠ len(${p}) + 1 = ${st[p].len + 1}: state ${q} mixes longer strings with the suffix we need. Split it: clone ${cl} copies ${q}'s edges and link, with len ${st[cl].len}.`,
            4,
            { p, q, clone: cl, 'len(clone)': st[cl].len },
          );
          const moved: number[] = [];
          while (p !== -1 && st[p].next.get(c) === q) {
            st[p].next.set(c, cl);
            moved.push(p);
            edgeMarks.set(`${p}>${cl}`, 'swap');
            p = st[p].link;
          }
          st[q].link = cl;
          st[cur].link = cl;
          edgeMarks.set(`link ${q}`, 'swap');
          edgeMarks.set(`link ${cur}`, 'new');
          t.snap(
            `Redirect the "${c}" edges of ${moved.join(' → ')} from ${q} to the clone ${cl}. Both ${q} and the new state ${cur} now link to ${cl}: the clone holds the shorter strings they share.`,
            5,
            { moved: moved.join(' '), 'link(q)': cl, 'link(cur)': cl },
          );
        }
      }
      last = cur;
      nodeMarks = new Map();
      edgeMarks = new Map();
      t.snap(
        `State ${cur} is the new last state. ${plural(st.length, 'state')} so far for "${built}".`,
        6,
        { last: cur, states: st.length },
      );
    }

    const total = distinctSubstrings(st);
    nodeMarks = new Map();
    t.snap(
      `Counting: each state v ≠ root stands for the strings of length len(link(v)) + 1 … len(v), so it adds len(v) − len(link(v)). ${st
        .slice(1)
        .map((s) => `${s.len} − ${st[s.link].len}`)
        .join(' + ')} = ${total} distinct non-empty substrings.`,
      7,
      { distinct: total },
    );

    const { path, ok } = walk(st, query);
    for (let i = 0; i < path.length; i++) {
      nodeMarks.set(path[i], 'path');
      if (i) edgeMarks.set(`${path[i - 1]}>${path[i]}`, 'path');
    }
    nodeMarks.set(path[path.length - 1], ok ? 'found' : 'removed');
    const stuck = query[path.length - 1];
    t.snap(
      ok
        ? `Is "${query}" a substring? Follow its letters from the root: ${path.join(' → ')}. Every edge exists, so yes – after only ${query.length} steps, however long the text is.`
        : `Is "${query}" a substring? From the root, "${query.slice(0, path.length - 1)}" leads to state ${path[path.length - 1]}, which has no "${stuck}" edge. So "${query}" does not occur in "${text}".`,
      8,
      { query, found: ok },
    );

    return t.finish(
      `"${text}" (${text.length} letters) gave ${plural(st.length, 'state')} (${plural(st.filter((s) => s.clone).length, 'clone')}) and ${plural(
        st.reduce((n, s) => n + s.next.size, 0),
        'edge',
      )}, recognising ${total} distinct substrings. "${query}" is ${ok ? '' : 'not '}one of them. Building took O(n) time; a substring check takes O(length of the query).`,
      8,
      { states: st.length, distinct: total, found: ok },
    );
  },
};
