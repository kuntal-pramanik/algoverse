import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { SceneTracer } from '../../../ui/scene-view/scene';
import { parseTurns, programPanel, randomTurns, turnsField, turnsPanel } from './turns';

type Variant = 'peterson' | 'check' | 'flags';
type Step = 'flag' | 'turn' | 'wait' | 'inside' | 'leave';

const STEPS: Record<Variant, readonly Step[]> = {
  peterson: ['flag', 'turn', 'wait', 'inside', 'leave'],
  check: ['wait', 'flag', 'inside', 'leave'],
  flags: ['flag', 'wait', 'inside', 'leave'],
};
const SHORT: Record<Step, string> = {
  flag: 'flag on',
  turn: 'turn',
  wait: 'check',
  inside: 'inside',
  leave: 'flag off',
};
const NAMES = ['A', 'B'];

export const PETERSON: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'peterson',
  legend: [
    { state: 'active', label: 'Runs now' },
    { state: 'visited', label: 'Done' },
    { state: 'compare', label: 'Has to wait' },
    { state: 'found', label: 'In the critical section' },
    { state: 'removed', label: 'Rule broken' },
  ],
  help: 'Type who takes the next step, for example ABAB. When the order ends, the threads take turns. Try the two simpler ideas to see why both flags and the turn are needed.',
  fields: [
    {
      id: 'variant',
      label: 'Idea',
      kind: 'choice',
      default: 'peterson',
      options: [
        { id: 'peterson', label: 'Peterson' },
        { id: 'check', label: 'Check, then flag' },
        { id: 'flags', label: 'Flags only' },
      ],
    },
    turnsField('ABABBAAAB', 'A, B'),
  ],
  examples: [
    { label: 'Both get in (broken idea)', values: { variant: 'check', turns: 'ABABAB' } },
    { label: 'Both wait forever (broken idea)', values: { variant: 'flags', turns: 'ABABAB' } },
    { label: 'A alone is never held up', values: { turns: 'AAAAABBBBB' } },
  ],
  code: (v) => [
    'each thread runs (me, other):',
    ...STEPS[v['variant'] as Variant].map(
      (s) =>
        ({
          flag: '  flag[me] ← true            ▸ I want to go in',
          turn: '  turn ← other               ▸ after you',
          wait:
            v['variant'] === 'peterson'
              ? '  while flag[other] and turn = other: wait'
              : '  while flag[other]: wait',
          inside: '  critical section           ▸ at most one thread',
          leave: '  flag[me] ← false',
        })[s],
    ),
  ],
  random: (rand) => ({ turns: randomTurns(rand, 'AB', 12) }),
  run: (v) => {
    const variant = v['variant'] as Variant;
    const steps = STEPS[variant];
    const order = parseTurns(v['turns'], 'AB', 24);
    const flag = [false, false];
    const pc = [0, 0];
    let turn = -1;
    let now = -1;
    let who = -1;
    const waiting = [false, false];
    let broken = false;
    let stuck = false;
    const at = (k: number) => steps[pc[k]] as Step | undefined;
    const inside = (k: number) => at(k) === 'inside' || at(k) === 'leave';
    const both = () => inside(0) && inside(1);
    const t = new SceneTracer(() => ({
      chips: [
        {
          label: 'in the critical section',
          value: both() ? 'A and B!' : inside(0) ? 'A' : inside(1) ? 'B' : 'nobody',
        },
      ],
      panels: [
        turnsPanel(order, now),
        {
          kind: 'cells',
          label: 'shared variables',
          cells: [
            ...NAMES.map((n, k) => ({
              id: n,
              value: flag[k] ? 'true' : 'false',
              caption: `flag[${n}]`,
              state: flag[k] ? ('frontier' as const) : ('default' as const),
            })),
            ...(variant === 'peterson'
              ? [
                  {
                    id: 'turn',
                    value: turn < 0 ? '–' : NAMES[turn],
                    caption: 'turn',
                    state: 'pivot' as const,
                  },
                ]
              : []),
          ],
        },
        programPanel(
          NAMES,
          steps.map((s) => SHORT[s]),
          (k) => pc[k],
          (k) =>
            both()
              ? 'removed'
              : inside(k)
                ? 'found'
                : waiting[k]
                  ? 'compare'
                  : k === who
                    ? 'active'
                    : 'default',
        ),
      ],
    }));
    const vars = () => ({
      'flag[A]': flag[0],
      'flag[B]': flag[1],
      ...(variant === 'peterson' ? { turn: turn < 0 ? '–' : NAMES[turn] } : {}),
    });
    t.snap(
      `Goal: let only one of two threads into the critical section at a time, using nothing but normal variables. ${
        {
          peterson:
            'Peterson: say that you want to go in, then politely let the other one go first.',
          check: 'First idea: look whether the other flag is off, then switch on your own.',
          flags: 'Second idea: switch on your flag first, then wait until the other flag is off.',
        }[variant]
      }`,
      -1,
      vars(),
    );
    for (let i = 0; pc.some((p) => p < steps.length); i++) {
      if (i >= order.length) {
        const next = order[i - 1] === 'A' ? 1 : 0;
        order.push(NAMES[pc[next] < steps.length ? next : 1 - next]);
      }
      now = i;
      const k = NAMES.indexOf(order[i]);
      const o = 1 - k;
      const [me, other] = [NAMES[k], NAMES[o]];
      who = k;
      const step = at(k);
      const line = pc[k] + 1;
      if (!step) {
        t.snap(`${me} is already finished, so nothing happens.`, -1, vars());
        continue;
      }
      if (step === 'flag') {
        flag[k] = true;
        pc[k]++;
        const now2 = both();
        broken ||= now2;
        t.snap(
          now2
            ? `${me} switches on its flag and goes in. But ${other} is inside too! Both had looked before either flag was on.`
            : `${me} switches on its flag: "I want to go in".`,
          line,
          vars(),
        );
      } else if (step === 'turn') {
        turn = o;
        pc[k]++;
        t.snap(
          `${me} sets turn to ${other}: "if we both want to go in, you go first".`,
          line,
          vars(),
        );
      } else if (step === 'wait') {
        const blocked = flag[o] && (variant !== 'peterson' || turn === o);
        waiting[k] = blocked;
        if (blocked) {
          stuck = waiting[o] && flag[k] && variant === 'flags';
          t.snap(
            stuck
              ? `${me} sees the flag of ${other} and waits. ${other} waits for ${me} as well. Nobody will ever switch off a flag: a deadlock.`
              : `${me} checks: flag[${other}] is true${variant === 'peterson' ? ` and it is the turn of ${other}` : ''}. ${me} has to wait.`,
            line,
            vars(),
          );
          if (stuck) break;
          continue;
        }
        pc[k]++;
        t.snap(
          `${me} checks: ${!flag[o] ? `flag[${other}] is false` : `${other} wants to go in too, but it is the turn of ${me}`}. ${variant === 'check' ? 'The way seems free.' : `${me} enters the critical section.`}`,
          line,
          vars(),
        );
      } else if (step === 'inside') {
        pc[k]++;
        t.snap(
          `${me} works in the critical section${both() ? `, at the same time as ${other}. Shared data can be damaged` : `. ${other} cannot come in now`}.`,
          line,
          vars(),
        );
      } else {
        flag[k] = false;
        pc[k]++;
        t.snap(`${me} leaves and switches its flag off.`, line, vars());
      }
    }
    who = -1;
    if (!stuck) now = order.length;
    return t.finish(
      stuck
        ? 'Deadlock: both flags are on and both threads wait forever. Peterson adds the variable "turn" to break exactly this tie.'
        : broken
          ? 'The rule was broken: both threads were inside at the same time. Between looking and switching on the flag there is a gap, and the other thread slipped through it.'
          : variant === 'peterson'
            ? 'Both threads were inside, one after the other. "turn" can have only one value, so when both want to go in, exactly one passes. This holds for every order of the steps.'
            : 'This time it went well, but only because of this order. Try one of the examples to see the idea fail.',
      -1,
      { broken, deadlock: stuck },
    );
  },
};
