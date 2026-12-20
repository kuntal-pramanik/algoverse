import { AlgorithmScenario, ScenarioField } from '../../../layout/scenario-page/scenario';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixPanel, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import {
  END,
  EPSILON,
  Grammar,
  LL_GRAMMAR,
  firstFollow,
  isNt,
  parseGrammar,
  prodText,
} from './grammar';

/** Grammars typed on one line use ";" between rules. */
export const oneLine = (g: string): string => g.replace(/\n/g, '; ');

export const GRAMMAR_HELP =
  'One rule per non-terminal, rules separated by ";": E → T E\' | ε. Words starting with a capital letter are non-terminals, everything else is a terminal; separate symbols by spaces. Write ε (or eps) for the empty alternative; "->" works as the arrow.';

export const grammarField = (value: string): ScenarioField => ({
  id: 'grammar',
  label: 'Grammar',
  kind: 'text',
  default: oneLine(value),
});

export const SAMPLE_GRAMMARS: readonly string[] = [
  LL_GRAMMAR,
  'S → a S b | ε',
  'S → A B; A → a A | ε; B → b B | c',
  'L → ( L ) L | ε',
  "S → i E t S S' | a; S' → e S | ε; E → b",
];

/** The rules, numbered, with one row marked. */
export const rulesPanel = (
  g: Grammar,
  mark: (prod: number) => VisualState | undefined,
  label = 'rules',
  first = 0,
): MatrixPanel =>
  matrixPanel(
    label,
    g.prods.slice(first).map((p) => [prodText(p)]),
    (r) => mark(r + first),
    { rows: g.prods.slice(first).map((_, i) => String(i + first)), cellSize: 200 },
  );

const setText = (s: ReadonlySet<string>) => (s.size ? `{ ${[...s].join(', ')} }` : '');

export const FIRST_FOLLOW: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'first-follow',
  legend: [
    { state: 'active', label: 'Rule being used' },
    { state: 'new', label: 'Grew in this step' },
    { state: 'found', label: 'Final' },
  ],
  help: GRAMMAR_HELP,
  fields: [grammarField(LL_GRAMMAR)],
  examples: [
    { label: 'Balanced a…b', values: { grammar: 'S → a S b | ε' } },
    { label: 'Both parts optional', values: { grammar: 'S → A B; A → a A | ε; B → b B | ε' } },
    { label: 'Dangling else', values: { grammar: oneLine(SAMPLE_GRAMMARS[4]) } },
  ],
  code: () => [
    'FIRST(a) = { a } for every terminal a',
    'repeat until nothing changes: for each rule A → X1 … Xn',
    '  FIRST(A) += FIRST(X1) − ε; if X1 can be empty, also FIRST(X2), …; if all can be empty, add ε',
    'FOLLOW(start) = { $ }',
    'repeat until nothing changes: for each rule A → … B β',
    '  FOLLOW(B) += FIRST(β) − ε',
    '  if β can be empty: FOLLOW(B) += FOLLOW(A)',
    'done: FIRST and FOLLOW of every non-terminal',
  ],
  random: (rand) => ({
    grammar: oneLine(SAMPLE_GRAMMARS[Math.floor(rand() * SAMPLE_GRAMMARS.length)]),
  }),
  run: (v) => {
    const g = parseGrammar(v['grammar']);
    const { changes, first: fullFirst, rounds } = firstFollow(g);
    const first = new Map(g.nts.map((n) => [n, new Set<string>()]));
    const follow = new Map(g.nts.map((n) => [n, new Set<string>()]));
    let rule = -1;
    let grew: [string, number] | null = null;
    let done = false;
    let round = 0;

    const t = new SceneTracer(() => ({
      chips: [{ label: 'round', value: round || '–' }],
      panels: [
        rulesPanel(g, (p) => (p === rule ? 'active' : undefined)),
        matrixPanel(
          'sets',
          g.nts.map((n) => [setText(first.get(n)!), setText(follow.get(n)!)]),
          (r, c) =>
            grew && grew[0] === g.nts[r] && grew[1] === c ? 'new' : done ? 'found' : undefined,
          { rows: [...g.nts], cols: ['FIRST', 'FOLLOW'], cellSize: 130 },
        ),
      ],
    }));
    const vars = () => ({ round, rule: rule >= 0 ? prodText(g.prods[rule]) : '–' });

    t.snap(
      `Goal: for every non-terminal, find FIRST – the tokens its text can start with – and FOLLOW – the tokens that can come right after it. A predictive parser needs both to choose a rule by looking at one token. Both are found by applying simple rules again and again until nothing changes (a fixed point).`,
      0,
      vars(),
    );
    let lastRound = 0;
    const roundEnd = (which: 'FIRST' | 'FOLLOW', r: number, line: number) => {
      rule = -1;
      grew = null;
      round = r;
      t.snap(
        `Round ${r} changed nothing, so ${which} is complete: going through the rules again would give the same sets.`,
        line,
        vars(),
      );
    };
    for (const c of changes.filter((x) => x.which === 'first')) {
      if (c.round !== lastRound && lastRound)
        t.snap(
          `Round ${lastRound} added something, so go through all rules again: a set that grew can make others grow.`,
          1,
          vars(),
        );
      lastRound = c.round;
      round = c.round;
      rule = c.prod;
      c.added.forEach((x) => first.get(c.nt)!.add(x));
      grew = [c.nt, 0];
      const p = g.prods[c.prod];
      const why = !p.rhs.length
        ? `${c.nt} can produce the empty text, so ε is in FIRST(${c.nt}).`
        : !isNt(g, p.rhs[0])
          ? `The rule starts with the terminal ${p.rhs[0]}, so ${c.nt} can start with it.`
          : c.added.includes(EPSILON)
            ? `Every symbol of ${p.rhs.join(' ')} can be empty, so ${c.nt} can be empty too.`
            : `The rule starts with ${p.rhs[0]}${fullFirst.get(p.rhs[0])?.has(EPSILON) ? ', which can be empty – so the symbols after it count too' : ''}: what can start ${p.rhs.join(' ')} can start ${c.nt}.`;
      t.snap(`${prodText(p)}: add ${c.added.join(', ')} to FIRST(${c.nt}). ${why}`, 2, vars());
    }
    roundEnd('FIRST', rounds.first, 1);

    follow.get(g.start)!.add(END);
    grew = [g.start, 1];
    round = 0;
    t.snap(
      `Now FOLLOW. The start symbol ${g.start} is followed by the end of the input, written $.`,
      3,
      vars(),
    );
    lastRound = 0;
    for (const c of changes.filter((x) => x.which === 'follow')) {
      if (c.round !== lastRound && lastRound)
        t.snap(`Round ${lastRound} added something, so go through all rules again.`, 4, vars());
      lastRound = c.round;
      round = c.round;
      rule = c.prod;
      c.added.forEach((x) => follow.get(c.nt)!.add(x));
      grew = [c.nt, 1];
      const p = g.prods[c.prod];
      const viaFirst = c.why && c.added.some((x) => firstOfAfter(x, c.why));
      t.snap(
        c.why && viaFirst
          ? `In ${prodText(p)}, ${c.nt} is followed by ${c.why}: add ${c.added.join(', ')} (from FIRST(${c.why})) to FOLLOW(${c.nt}).`
          : `In ${prodText(p)}, ${c.why ? `what follows ${c.nt} (${c.why}) can be empty` : `${c.nt} is at the end`} – so whatever follows ${p.lhs} also follows ${c.nt}: add ${c.added.join(', ')}.`,
        c.why && viaFirst ? 5 : 6,
        vars(),
      );
    }
    roundEnd('FOLLOW', rounds.follow, 4);
    function firstOfAfter(x: string, seq: string): boolean {
      const syms = seq.split(' ');
      for (const s of syms) {
        if (!isNt(g, s)) return s === x;
        const f = fullFirst.get(s)!;
        if (f.has(x)) return true;
        if (!f.has(EPSILON)) return false;
      }
      return false;
    }
    rule = -1;
    grew = null;
    done = true;
    const nullable = g.nts.filter((n) => first.get(n)!.has(EPSILON));
    return t.finish(
      `Done after ${plural(rounds.first, 'round')} for FIRST and ${plural(rounds.follow, 'round')} for FOLLOW. ${nullable.length ? `${nullable.join(', ')} can be empty, which is exactly when FOLLOW is needed.` : 'No non-terminal can be empty, so FIRST alone decides every rule.'}`,
      7,
      Object.fromEntries(g.nts.map((n) => [`FIRST(${n})`, [...first.get(n)!].join(' ')])),
    );
  },
};
