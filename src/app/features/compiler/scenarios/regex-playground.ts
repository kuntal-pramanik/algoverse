import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { closure, move } from './regex';
import { automataOf, dfaDrawing, setText, stateName } from './nfa-to-dfa';
import { REGEX_FIELD, REGEX_HELP, nfaDrawing } from './regex-to-nfa';

const MAX_TEXT = 30;

const PAIRS: readonly [pattern: string, text: string][] = [
  ['(a|b)*abb', 'babb'],
  ['go+d', 'god good goood gd'],
  ['ab*c', 'ac abc abbbc abd'],
  ['x(0|1)+', 'x01 x2 x110'],
  ['(ab)?c', 'c abc ababc'],
  ['a(b|c)+', 'abcbx ad acc'],
];

export const REGEX_PLAYGROUND: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'regex-playground',
  legend: [
    { state: 'active', label: 'Current state(s) / letter' },
    { state: 'compare', label: 'Being tried' },
    { state: 'found', label: 'Match' },
    { state: 'removed', label: 'Stuck: no way on' },
  ],
  help:
    REGEX_HELP +
    ` The text may be up to ${MAX_TEXT} characters. "Find every match" looks for the longest match from each position, left to right, like a tokenizer does.`,
  fields: [
    {
      id: 'goal',
      label: 'Goal',
      kind: 'choice',
      default: 'whole',
      options: [
        { id: 'whole', label: 'Does the whole text match?' },
        { id: 'find', label: 'Find every match' },
      ],
    },
    {
      id: 'machine',
      label: 'Automaton',
      kind: 'choice',
      default: 'dfa',
      options: [
        { id: 'dfa', label: 'DFA: one state' },
        { id: 'nfa', label: 'NFA: a set of states' },
      ],
    },
    { ...REGEX_FIELD, default: PAIRS[0][0] },
    { id: 'text', label: 'Text', kind: 'text', default: PAIRS[0][1] },
  ],
  examples: [
    { label: 'Find words', values: { goal: 'find', pattern: 'go+d', text: 'god good goood gd' } },
    {
      label: 'Same run on the NFA',
      values: { machine: 'nfa', pattern: '(a|b)*abb', text: 'babb' },
    },
    { label: 'No match', values: { pattern: '(a|b)*abb', text: 'abba' } },
  ],
  code: (v) =>
    v['goal'] === 'find'
      ? [
          'from ← 0',
          'while from < length: start the automaton',
          '  read letters from position from on, as long as the automaton can go on',
          '  remember the last position where it accepted',
          '  match found: report it and continue after it',
          '  no match: continue at from + 1',
          'report all matches',
        ]
      : [
          'current ← start state(s)',
          'for each letter c of the text:',
          '  current ← where c leads from current',
          '  nowhere: stop – the text cannot match',
          'match if current is (or contains) an accepting state',
        ],
  random: (rand) => {
    const [pattern, text] = PAIRS[Math.floor(rand() * PAIRS.length)];
    return { pattern, text };
  },
  run: (v) => {
    const { src, nfa, dfa } = automataOf(v['pattern']);
    const text = (v['text'] ?? '').replace(/\r?\n/g, ' ');
    if (text.length > MAX_TEXT)
      throw new InputError(`Keep the text to at most ${MAX_TEXT} characters.`);
    if (!text && v['goal'] === 'find') throw new InputError('Type a text to search in first.');
    const useDfa = v['machine'] !== 'nfa';
    const find = v['goal'] === 'find';

    // a machine-neutral view: the current states
    const start = useDfa ? [0] : closure(nfa, [nfa.start]);
    const step = (cur: readonly number[], c: string): number[] =>
      useDfa
        ? dfa.next[cur[0]]?.[c] === undefined
          ? []
          : [dfa.next[cur[0]][c]]
        : closure(nfa, move(nfa, cur, c));
    const accepts = (cur: readonly number[]) =>
      useDfa ? cur.length > 0 && dfa.accepting[cur[0]] : cur.includes(nfa.accept);
    const name = (cur: readonly number[]) =>
      !cur.length ? 'nothing' : useDfa ? stateName(cur[0]) : setText(cur);

    let cur: number[] = start;
    let at = -1;
    let from = 0;
    let stuck = false;
    const matches: [number, number][] = [];
    const t = new SceneTracer(() => {
      const shown = new Set(nfa.states.map((s) => s.id));
      const g = useDfa
        ? dfaDrawing(
            dfa,
            () => true,
            (s) => (cur.includes(s) ? (stuck ? 'removed' : 'active') : undefined),
          )
        : nfaDrawing(nfa, shown, new Set(nfa.edges.map((_, i) => i)), (s) =>
            cur.includes(s) ? 'active' : undefined,
          );
      const cellState = (i: number): VisualState => {
        if (matches.some(([a, b]) => i >= a && i < b)) return 'found';
        if (i === at) return stuck ? 'removed' : 'active';
        if (i >= from && i < at) return 'compare';
        return 'default';
      };
      return {
        chips: [
          { label: 'pattern', value: src },
          { label: useDfa ? 'state' : 'states', value: name(cur) },
          ...(find ? [{ label: 'matches', value: matches.length }] : []),
        ],
        panels: [
          {
            kind: 'cells',
            label: 'text',
            cells: [...(text || ' ')].map((c, i): CellDatum => ({
              id: i,
              value: c === ' ' ? '␣' : c,
              state: text ? cellState(i) : 'muted',
            })),
            pointers:
              at >= 0 && at < text.length ? [{ index: at, label: 'read', tone: 'active' }] : [],
            size: 36,
          },
          graphPanel(useDfa ? 'DFA' : 'NFA', g.nodes, g.edges, useDfa ? 20 : 15),
        ],
      };
    });
    const vars = () => ({ position: Math.max(0, at), current: name(cur) });

    t.snap(
      find
        ? `Goal: find every place in the text where "${src}" matches. From each position the ${useDfa ? 'DFA' : 'NFA'} reads as far as it can, and the longest accepted piece is a match – the same rule a tokenizer uses.`
        : `Goal: does the whole text "${text}" match "${src}"? The ${useDfa ? 'DFA is always in one state and follows one arrow per letter' : 'NFA can be in several states at once: we follow all of them together, with their ε-arrows'}.`,
      0,
      vars(),
    );

    if (!find) {
      t.snap(
        `Start in ${name(cur)}${!useDfa ? ' – the start state and everything its ε-arrows reach' : ''}.`,
        0,
        vars(),
      );
      for (at = 0; at < text.length; at++) {
        const c = text[at];
        const next = step(cur, c);
        if (!next.length) {
          stuck = true;
          t.snap(
            `"${c}" leads nowhere from ${name(cur)}: the text cannot match, whatever follows.`,
            3,
            vars(),
          );
          return t.finish(`No match: "${text}" is stuck at position ${at}.`, 4, { match: false });
        }
        const before = name(cur);
        cur = next;
        t.snap(`Read "${c}": ${before} ─${c}→ ${name(cur)}.`, 2, vars());
      }
      at = text.length;
      const ok = accepts(cur);
      return t.finish(
        ok
          ? `The text is used up in ${name(cur)}, which ${useDfa ? 'is' : 'contains'} an accepting state: "${text}" matches. Cost: ${plural(text.length, 'step')}, one per letter${useDfa ? '' : ', each with a set of states'}.`
          : `The text is used up in ${name(cur)}, which ${useDfa ? 'is not accepting' : 'has no accepting state'}: "${text}" does not match.`,
        4,
        { match: ok },
      );
    }

    while (from < text.length) {
      cur = start;
      at = from;
      stuck = false;
      let last = accepts(cur) ? from : -1;
      t.snap(`Start the automaton at position ${from}.`, 1, vars());
      while (at < text.length) {
        const next = step(cur, text[at]);
        if (!next.length) {
          stuck = true;
          t.snap(`"${text[at]}" leads nowhere from ${name(cur)}: stop reading here.`, 2, vars());
          break;
        }
        cur = next;
        at++;
        if (accepts(cur)) last = at;
        t.snap(
          `Read "${text[at - 1]}" → ${name(cur)}.${accepts(cur) ? ` Accepting: "${text.slice(from, at)}" matches so far – remember it, a longer match may follow.` : ''}`,
          accepts(cur) ? 3 : 2,
          vars(),
        );
      }
      stuck = false;
      if (last > from) {
        matches.push([from, last]);
        at = -1;
        t.snap(
          `The longest match from position ${from} is "${text.slice(from, last)}". Continue after it, at ${last}.`,
          4,
          vars(),
        );
        from = last;
      } else {
        at = -1;
        t.snap(`No match starts at position ${from}. Try position ${from + 1}.`, 5, vars());
        from++;
      }
    }
    cur = [];
    return t.finish(
      matches.length
        ? `Found ${plural(matches.length, 'match', 'matches')}: ${matches.map(([a, b]) => `"${text.slice(a, b)}"`).join(', ')}.`
        : `"${src}" matches nowhere in the text.`,
      6,
      { matches: matches.length },
    );
  },
};
