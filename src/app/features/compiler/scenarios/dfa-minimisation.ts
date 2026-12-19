import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer, graphPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Dfa } from './regex';
import { automataOf, dfaDrawing, stateName } from './nfa-to-dfa';
import { REGEX_FIELD, REGEX_HELP } from './regex-to-nfa';

const PATTERNS = ['(a|b)*abb', 'ab|cb', '(a|b)*', 'a(b|c)*', 'x(0|1)*1', '(ab|b)*'];

/** Numbers groups by the first state in them, so the start state is always in group 0. */
function renumber(keys: readonly string[]): number[] {
  const ids = new Map<string, number>();
  return keys.map((k) => {
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k)!;
  });
}

/** Partitions of Moore's algorithm, from accepting / not accepting to the final one. */
export function refinements(dfa: Dfa): number[][] {
  const out = [renumber(dfa.accepting.map(String))];
  for (;;) {
    const g = out.at(-1)!;
    const next = renumber(
      g.map((x, s) => `${x}|${dfa.alphabet.map((c) => g[dfa.next[s][c] ?? -1] ?? '-').join(',')}`),
    );
    if (new Set(next).size === new Set(g).size) return out;
    out.push(next);
  }
}

/** The DFA whose states are the groups. */
export function quotient(dfa: Dfa, group: readonly number[]): Dfa {
  const n = new Set(group).size;
  const rep = Array.from({ length: n }, (_, g) => group.indexOf(g));
  return {
    sets: [],
    alphabet: dfa.alphabet,
    accepting: rep.map((s) => dfa.accepting[s]),
    next: rep.map((s) =>
      Object.fromEntries(
        dfa.alphabet
          .filter((c) => dfa.next[s][c] !== undefined)
          .map((c) => [c, group[dfa.next[s][c]]]),
      ),
    ),
  };
}

const gName = (g: number) => `g${g + 1}`;

export const DFA_MINIMISATION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'dfa-minimisation',
  legend: [
    { state: 'active', label: 'Group being checked' },
    { state: 'removed', label: 'Behaves differently: split off' },
    { state: 'found', label: 'State of the minimal DFA' },
    { state: 'sorted', label: 'Accepting' },
  ],
  help:
    REGEX_HELP +
    ' The pattern becomes a DFA by the subset construction; then states that no text can tell apart are merged.',
  fields: [{ ...REGEX_FIELD, default: PATTERNS[0] }],
  examples: [
    { label: 'Shared ending', values: { pattern: 'ab|cb' } },
    { label: 'All accepting', values: { pattern: '(a|b)*' } },
    { label: 'Already minimal', values: { pattern: 'x(0|1)*1' } },
  ],
  code: () => [
    'split the states into two groups: accepting | not accepting',
    'repeat:',
    '  for every state, note the group that each letter leads to',
    '  states of one group that lead to different groups are split apart',
    'until no group was split',
    'every group becomes one state of the minimal DFA',
  ],
  random: (rand) => ({ pattern: PATTERNS[Math.floor(rand() * PATTERNS.length)] }),
  run: (v) => {
    const { src, dfa } = automataOf(v['pattern']);
    const rounds = refinements(dfa);
    let group = rounds[0];
    let focus = -1;
    let split: readonly number[] = [];
    let showTargets = false;
    let minimal: Dfa | null = null;
    const n = dfa.next.length;

    const t = new SceneTracer(() => {
      const d = dfaDrawing(
        dfa,
        () => true,
        (s) => (split.includes(s) ? 'removed' : group[s] === focus ? 'active' : undefined),
        undefined,
        (s) => ({ badge: gName(group[s]) }),
      );
      const panels = [
        graphPanel('DFA (badge: group)', d.nodes, d.edges, 20),
        matrixPanel(
          'group of each state, and where each letter leads',
          dfa.next.map((row, s) => [
            gName(group[s]),
            ...dfa.alphabet.map((c) =>
              !showTargets ? '' : row[c] === undefined ? '–' : gName(group[row[c]]),
            ),
          ]),
          (r) => (split.includes(r) ? 'removed' : group[r] === focus ? 'active' : undefined),
          {
            rows: dfa.next.map((_, s) => stateName(s) + (dfa.accepting[s] ? '*' : '')),
            cols: ['group', ...dfa.alphabet],
            cellSize: 42,
          },
        ),
      ];
      if (minimal) {
        const m = dfaDrawing(
          minimal,
          () => true,
          () => 'found',
          undefined,
          (g) => ({
            label: gName(g),
            sub: dfa.next
              .map((_, s) => s)
              .filter((s) => group[s] === g)
              .map(stateName)
              .join(''),
          }),
        );
        panels.push(graphPanel('minimal DFA', m.nodes, m.edges, 20));
      }
      return { chips: [{ label: 'groups', value: new Set(group).size }], panels };
    });
    const vars = () => ({ groups: new Set(group).size, states: n });
    const members = (g: number, of = group) =>
      of
        .map((x, s) => (x === g ? stateName(s) : ''))
        .filter(Boolean)
        .join(', ');

    t.snap(
      `Goal: find the smallest DFA for "${src}". Two states can be merged when no text can tell them apart – from both, the same texts lead to acceptance. Start by assuming everything is the same and split groups only when there is a proof that they differ.`,
      -1,
      vars(),
    );
    const accepting = dfa.accepting.filter(Boolean).length;
    t.snap(
      accepting === n
        ? `Every state accepts, so they all start in one group g1: ${members(0)}.`
        : `The empty text already tells accepting states from the others: ${gName(group[dfa.accepting.indexOf(true)])} = {${members(group[dfa.accepting.indexOf(true)])}} accepts, ${gName(group[dfa.accepting.indexOf(false)])} = {${members(group[dfa.accepting.indexOf(false)])}} does not.`,
      0,
      vars(),
    );
    for (let r = 1; r <= rounds.length; r++) {
      showTargets = true;
      t.snap(
        `Round ${r}: for every state, write down which group each letter leads to (– means no arrow). States in one group must agree on every letter.`,
        2,
        vars(),
      );
      if (r === rounds.length) break;
      const next = rounds[r];
      for (let g = 0; g < new Set(group).size; g++) {
        const inG = group.map((x, s) => (x === g ? s : -1)).filter((s) => s >= 0);
        const parts = [...new Set(inG.map((s) => next[s]))];
        if (parts.length < 2) continue;
        focus = g;
        split = inG.filter((s) => next[s] !== next[inG[0]]);
        const sig = (s: number) =>
          dfa.alphabet
            .map((c) => (dfa.next[s][c] === undefined ? '–' : gName(group[dfa.next[s][c]])))
            .join(' ');
        t.snap(
          `${gName(g)} = {${members(g)}} must split: ${stateName(inG[0])} goes to (${sig(inG[0])}), but ${split.map((s) => `${stateName(s)} goes to (${sig(s)})`).join(', ')}. Some text leads one of them to acceptance and the other not.`,
          3,
          vars(),
        );
      }
      focus = -1;
      split = [];
      group = next;
      showTargets = false;
      t.snap(
        `After round ${r} there are ${plural(new Set(group).size, 'group')}. Check again: a split can make other groups disagree.`,
        3,
        vars(),
      );
    }
    t.snap(
      `No group had to be split in this round, so nothing can tell the states inside a group apart. Stop.`,
      4,
      vars(),
    );
    minimal = quotient(dfa, group);
    const k = minimal.next.length;
    return t.finish(
      k === n
        ? `Every group has a single state: the DFA with ${plural(n, 'state')} was already minimal.`
        : `Every group becomes one state: ${plural(n, 'state')} shrink to ${k}. ${[
            ...new Set(group),
          ]
            .filter((g) => group.filter((x) => x === g).length > 1)
            .map((g) => `${members(g).replace(/, /g, ' and ')} merge into ${gName(g)}`)
            .join('; ')}. The minimal DFA is unique, up to the names of its states.`,
      5,
      { before: n, after: k },
    );
  },
};
