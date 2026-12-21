import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { BuildStep, EPS, Nfa, Re, parseRegex, patternText, thompson } from './regex';

export const SAMPLE_PATTERNS: readonly string[] = [
  '(a|b)*abb',
  'ab*c',
  'a(b|c)+',
  '(ab)?c',
  'x(0|1)*',
  'go+d|bad',
  '(a|bc)*d',
];

export const REGEX_FIELD = {
  id: 'pattern',
  label: 'Pattern',
  kind: 'text',
  default: SAMPLE_PATTERNS[0],
} as const;

export const REGEX_HELP =
  'Letters and digits match themselves. AB means A then B, A|B means A or B, A* repeats A zero or more times, A+ once or more, A? makes it optional. Brackets group. At most 24 characters.';

/** Graph nodes and arrows of an NFA (or a part of it). */
export function nfaDrawing(
  nfa: Nfa,
  shown: ReadonlySet<number>,
  shownEdges: ReadonlySet<number>,
  stateOf: (s: number) => VisualState | undefined,
  edgeOf: (e: number) => VisualState | undefined = () => undefined,
): { nodes: GraphNodeDatum[]; edges: GraphEdgeDatum[] } {
  return {
    nodes: nfa.states
      .filter((s) => shown.has(s.id))
      .map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        label: String(s.id),
        state: stateOf(s.id) ?? 'default',
        badge: s.id === nfa.start ? 'start' : s.id === nfa.accept ? 'accept' : undefined,
      })),
    edges: nfa.edges
      .map((e, i) => ({ e, i }))
      .filter(({ e, i }) => shownEdges.has(i) && shown.has(e.from) && shown.has(e.to))
      .map(({ e, i }) => ({
        id: `e${i}`,
        from: e.from,
        to: e.to,
        label: e.label,
        directed: true,
        dashed: e.label === EPS,
        curve: e.bend,
        state: edgeOf(i) ?? 'default',
      })),
  };
}

function describe(step: BuildStep, text: (r: Re) => string): string {
  const r = step.node;
  const t = `"${text(r)}"`;
  switch (r.kind) {
    case 'char':
      return `${t} is a single letter: a start state ${step.start} and an end state ${step.end}, joined by an arrow that reads "${r.c}".`;
    case 'cat':
      return `${t} is "${text(r.a)}" followed by "${text(r.b)}": an ε-arrow (it reads nothing) joins the end of the first piece to the start of the second.`;
    case 'alt':
      return `${t} is "${text(r.a)}" or "${text(r.b)}": a new start ${step.start} with ε-arrows into both choices, and ε-arrows from both ends into a new end ${step.end}.`;
    case 'star':
      return `${t} repeats "${text(r.a)}" zero or more times: new states ${step.start} and ${step.end}, an ε-arrow back to read it again, and an ε-arrow past it for zero times.`;
    case 'plus':
      return `${t} repeats "${text(r.a)}" at least once: like the star, with the ε-arrow back but without the one that skips it.`;
    case 'opt':
      return `${t} makes "${text(r.a)}" optional: an ε-arrow into it, and one past it, but no way back.`;
  }
}

const LINE: Readonly<Record<Re['kind'], number>> = {
  char: 0,
  cat: 1,
  alt: 2,
  star: 3,
  plus: 4,
  opt: 5,
};

export const REGEX_TO_NFA: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'regex-to-nfa',
  legend: [
    { state: 'new', label: 'Added in this step' },
    { state: 'active', label: 'Start and end of the piece' },
    { state: 'found', label: 'Accept state' },
  ],
  help: REGEX_HELP + ' Dashed arrows are ε-arrows: the automaton may take them without reading.',
  fields: [REGEX_FIELD],
  examples: [
    { label: 'Ends in abb', values: { pattern: '(a|b)*abb' } },
    { label: 'Optional and plus', values: { pattern: '(ab)?c+' } },
    { label: 'Two words', values: { pattern: 'go+d|bad' } },
  ],
  code: () => [
    'letter c:  start ─c→ end',
    'A B:  end of A ─ε→ start of B',
    'A|B:  new start ─ε→ A and B;  both ends ─ε→ new end',
    'A*:  new start and end; ε in, ε out, ε back, ε past',
    'A+:  like A*, without the ε past',
    'A?:  like A*, without the ε back',
    'the start and end of the whole pattern are the start and accept states',
  ],
  random: (rand) => ({ pattern: SAMPLE_PATTERNS[Math.floor(rand() * SAMPLE_PATTERNS.length)] }),
  run: (v) => {
    const src = patternText(v['pattern']);
    const re = parseRegex(src);
    const { nfa, steps } = thompson(re);
    const text = (r: Re) => src.slice(r.from, r.to);
    const states = new Set<number>();
    const edges = new Set<number>();
    let current: BuildStep | null = null;
    let done = false;
    const t = new SceneTracer(() => {
      const g = nfaDrawing(
        nfa,
        states,
        edges,
        (s) =>
          current?.states.includes(s)
            ? 'new'
            : current && (s === current.start || s === current.end)
              ? 'active'
              : done && s === nfa.accept
                ? 'found'
                : undefined,
        (e) => (current?.edges.includes(e) ? 'new' : undefined),
      );
      return {
        chips: [
          { label: 'states', value: states.size },
          { label: 'arrows', value: edges.size },
        ],
        panels: [
          {
            kind: 'cells',
            label: 'pattern',
            cells: [...src].map((c, i) => ({
              id: i,
              value: c,
              state:
                current && i >= current.node.from && i < current.node.to ? 'active' : 'default',
            })),
            size: 40,
          },
          graphPanel('NFA', g.nodes, g.edges, 17),
        ],
      };
    });
    const vars = () => ({ piece: current ? text(current.node) : '–', states: states.size });
    t.snap(
      `Goal: turn the pattern "${src}" into an automaton that a computer can run. Thompson's construction builds a small machine for every letter and glues the pieces together with ε-arrows, one rule per operator – from the innermost piece outwards.`,
      -1,
      vars(),
    );
    for (const step of steps) {
      current = step;
      step.states.forEach((s) => states.add(s));
      step.edges.forEach((e) => edges.add(e));
      t.snap(describe(step, text), LINE[step.node.kind], vars());
    }
    current = null;
    done = true;
    const eps = nfa.edges.filter((e) => e.label === EPS).length;
    return t.finish(
      `Done: the NFA has ${plural(nfa.states.length, 'state')} and ${plural(nfa.edges.length, 'arrow')}, ${eps} of them ε-arrows. A text matches if some path from state ${nfa.start} to state ${nfa.accept} reads exactly that text. The size grows only linearly with the pattern – at most 2 states per letter or operator.`,
      6,
      { states: nfa.states.length, arrows: nfa.edges.length, 'ε-arrows': eps },
    );
  },
};
