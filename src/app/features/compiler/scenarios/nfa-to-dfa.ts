import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { SceneTracer, graphPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import {
  Dfa,
  Nfa,
  alphabetOf,
  closure,
  dfaArrows,
  dfaLayout,
  move,
  parseRegex,
  patternText,
  subsetConstruction,
  thompson,
} from './regex';
import { REGEX_FIELD, REGEX_HELP, SAMPLE_PATTERNS, nfaDrawing } from './regex-to-nfa';

const MAX_DFA = 20;
export const stateName = (i: number): string => String.fromCharCode(65 + i);
export const setText = (s: readonly number[]): string => `{${s.join(',')}}`;

/** NFA and DFA of a pattern; throws when the DFA would be too large to draw. */
export function automataOf(text: string | undefined): {
  readonly src: string;
  readonly nfa: Nfa;
  readonly dfa: Dfa;
} {
  const src = patternText(text);
  const re = parseRegex(src);
  const { nfa } = thompson(re);
  const dfa = subsetConstruction(nfa, alphabetOf(re));
  if (dfa.sets.length > MAX_DFA)
    throw new InputError(
      `This pattern needs ${dfa.sets.length} DFA states – too many to draw. Try a shorter pattern.`,
    );
  return { src, nfa, dfa };
}

/** Graph of a DFA; arrows in both directions between two states are bent apart. */
export function dfaDrawing(
  dfa: Dfa,
  shown: (s: number) => boolean,
  stateOf: (s: number) => VisualState | undefined,
  edgeOf: (from: number, to: number) => VisualState | undefined = () => undefined,
  look: (s: number) => { label?: string; sub?: string; badge?: string } = () => ({}),
  arrowShown: (from: number, c: string) => boolean = () => true,
): { nodes: GraphNodeDatum[]; edges: GraphEdgeDatum[] } {
  const at = dfaLayout(dfa);
  const visible = {
    ...dfa,
    next: dfa.next.map((row, s) =>
      Object.fromEntries(Object.entries(row).filter(([c]) => arrowShown(s, c))),
    ),
  };
  const arrows = dfaArrows(visible).filter((a) => shown(a.from) && shown(a.to));
  const both = (a: { from: number; to: number }) =>
    a.from !== a.to && arrows.some((b) => b.from === a.to && b.to === a.from);
  return {
    nodes: dfa.next
      .map((_, s) => s)
      .filter(shown)
      .map((s) => ({
        id: s,
        ...at[s],
        label: stateName(s),
        badge: s === 0 ? 'start' : dfa.accepting[s] ? 'accept' : undefined,
        state: stateOf(s) ?? (dfa.accepting[s] ? 'sorted' : 'default'),
        ...look(s),
      })),
    edges: arrows.map((a) => ({
      id: `${a.from}>${a.to}`,
      from: a.from,
      to: a.to,
      label: a.label,
      directed: true,
      curve: both(a) ? 22 : undefined,
      state: edgeOf(a.from, a.to) ?? 'default',
    })),
  };
}

/** Transition table: one row per state, one column per letter. */
export const dfaTable = (
  label: string,
  dfa: Dfa,
  rows: number,
  mark: (row: number, col: number) => VisualState | undefined,
) =>
  matrixPanel(
    label,
    dfa.next
      .slice(0, rows)
      .map((row) => dfa.alphabet.map((c) => (row[c] === undefined ? '–' : stateName(row[c])))),
    mark,
    {
      rows: dfa.next.slice(0, rows).map((_, s) => stateName(s) + (dfa.accepting[s] ? '*' : '')),
      cols: [...dfa.alphabet],
      cellSize: 40,
    },
  );

export const NFA_TO_DFA: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'nfa-to-dfa',
  legend: [
    { state: 'compare', label: 'Reached by the letter (move)' },
    { state: 'active', label: 'Current DFA state' },
    { state: 'new', label: 'New DFA state or arrow' },
    { state: 'sorted', label: 'Accepting DFA state' },
  ],
  help:
    REGEX_HELP +
    ' The pattern is first turned into an NFA (see "Regular Expression to NFA"); every DFA state stands for a set of NFA states, shown under it.',
  fields: [REGEX_FIELD],
  examples: [
    { label: 'Ends in abb', values: { pattern: '(a|b)*abb' } },
    { label: 'Shared ending', values: { pattern: 'ab|cb' } },
    { label: 'Third letter from the end', values: { pattern: '(a|b)*a(a|b)(a|b)' } },
  ],
  code: () => [
    'A ← ε-closure({start}); A is unmarked',
    'while some DFA state D is unmarked: mark D',
    '  for each letter c:',
    '    U ← ε-closure(move(D, c))',
    '    if U is empty: no arrow (the text cannot match any more)',
    '    if U is new: add it as an unmarked DFA state',
    '    arrow D ─c→ U',
    'accepting: every DFA state that contains the accept state of the NFA',
  ],
  random: (rand) => ({ pattern: SAMPLE_PATTERNS[Math.floor(rand() * SAMPLE_PATTERNS.length)] }),
  run: (v) => {
    const { src, nfa, dfa } = automataOf(v['pattern']);
    const all = new Set(nfa.states.map((s) => s.id));
    const allEdges = new Set(nfa.edges.map((_, i) => i));
    let known = 0;
    let current = -1;
    let moved: readonly number[] = [];
    let reached: readonly number[] = [];
    let arrowsDone = new Set<string>();
    let fresh = -1;
    let freshArrow = '';
    let done = false;

    const t = new SceneTracer(() => {
      const g = nfaDrawing(nfa, all, allEdges, (s) =>
        moved.includes(s) ? 'compare' : reached.includes(s) ? 'active' : undefined,
      );
      const d = dfaDrawing(
        dfa,
        (s) => s < known,
        (s) =>
          s === fresh
            ? 'new'
            : s === current
              ? 'active'
              : done && dfa.accepting[s]
                ? 'sorted'
                : 'default',
        (from, to) => (`${from}>${to}` === freshArrow ? 'new' : undefined),
        (s) => ({ sub: setText(dfa.sets[s]) }),
        (s, c) => arrowsDone.has(`${s}:${c}`),
      );
      return {
        chips: [
          { label: 'pattern', value: src },
          { label: 'DFA states', value: known },
        ],
        panels: [
          graphPanel('NFA', g.nodes, g.edges, 15),
          graphPanel('DFA (each state is a set of NFA states)', d.nodes, d.edges, 20),
          dfaTable(
            'transition table',
            { ...dfa, next: dfa.next.map((row, s) => filterRow(row, s)) },
            known,
            (r) => (r === current ? 'active' : undefined),
          ),
        ],
      };
    });
    function filterRow(row: Readonly<Record<string, number>>, s: number): Record<string, number> {
      return Object.fromEntries(Object.entries(row).filter(([c]) => arrowsDone.has(`${s}:${c}`)));
    }
    const vars = () => ({ D: current >= 0 ? stateName(current) : '–', 'DFA states': known });

    t.snap(
      `Goal: turn the NFA of "${src}" into a DFA, which is always in exactly one state – so running it costs one table lookup per letter. Idea: a DFA state stands for the set of all NFA states the NFA could be in at the same time.`,
      -1,
      vars(),
    );
    known = 1;
    fresh = 0;
    reached = dfa.sets[0];
    t.snap(
      `Before reading anything, the NFA can be in its start state ${nfa.start} and every state reachable by ε-arrows from it: A = ε-closure({${nfa.start}}) = ${setText(dfa.sets[0])}.`,
      0,
      vars(),
    );
    for (let d = 0; d < dfa.sets.length; d++) {
      current = d;
      fresh = -1;
      freshArrow = '';
      moved = [];
      reached = dfa.sets[d];
      t.snap(
        `Mark ${stateName(d)} = ${setText(dfa.sets[d])} and work out where each letter leads from it.`,
        1,
        vars(),
      );
      for (const c of dfa.alphabet) {
        moved = move(nfa, dfa.sets[d], c);
        const u = closure(nfa, moved);
        reached = u;
        fresh = -1;
        freshArrow = '';
        if (!u.length) {
          t.snap(
            `From ${stateName(d)}, no NFA state has a "${c}"-arrow. So there is no "${c}"-arrow in the DFA: reading "${c}" here means the text cannot match.`,
            4,
            vars(),
          );
          continue;
        }
        const to = dfa.next[d][c];
        const isNew = to === known;
        if (isNew) {
          known++;
          fresh = to;
        }
        arrowsDone = new Set([...arrowsDone, `${d}:${c}`]);
        freshArrow = `${d}>${to}`;
        t.snap(
          `"${c}" from ${stateName(d)}: move gives ${setText(moved)}, and with the ε-arrows ${setText(u)}. ${isNew ? `That set is new: call it ${stateName(to)}.` : `That set is ${stateName(to)}, which we already have.`} Arrow ${stateName(d)} ─${c}→ ${stateName(to)}.`,
          isNew ? 5 : 6,
          vars(),
        );
      }
    }
    current = -1;
    fresh = -1;
    freshArrow = '';
    moved = [];
    reached = [nfa.accept];
    done = true;
    const acc = dfa.accepting.map((a, s) => (a ? stateName(s) : '')).filter(Boolean);
    return t.finish(
      `Done: ${plural(nfa.states.length, 'NFA state')} became ${plural(dfa.sets.length, 'DFA state')}. ${acc.join(', ')} contain${acc.length === 1 ? 's' : ''} the NFA accept state ${nfa.accept}, so ${acc.length === 1 ? 'it is' : 'they are'} accepting. In the worst case a DFA needs 2ⁿ states, but usually it is small.`,
      7,
      { 'NFA states': nfa.states.length, 'DFA states': dfa.sets.length, accepting: acc.join(' ') },
    );
  },
};
