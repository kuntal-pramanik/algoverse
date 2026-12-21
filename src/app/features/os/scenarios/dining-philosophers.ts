import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';

type Plan = 'left' | 'order' | 'waiter' | 'both';
type Phase = 'hungry' | 'one fork' | 'eating' | 'full';

const CODE: Record<Plan, readonly string[]> = {
  left: [
    'each philosopher:',
    '  take the left fork (wait until it is free)',
    '  take the right fork (wait until it is free)',
    '  eat',
    '  put both forks down',
  ],
  order: [
    'each philosopher:',
    '  take the fork with the smaller number (wait)',
    '  take the fork with the larger number (wait)',
    '  eat',
    '  put both forks down',
  ],
  waiter: [
    'each philosopher:',
    '  ask the waiter (at most n − 1 may hold forks), take the left fork',
    '  take the right fork (wait until it is free)',
    '  eat',
    '  put both forks down',
  ],
  both: [
    'each philosopher:',
    '  wait until both forks are free',
    '  take both in one step',
    '  eat',
    '  put both forks down',
  ],
};
const RING = 135;

export const DINING_PHILOSOPHERS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'dining-philosophers',
  legend: [
    { state: 'default', label: 'Hungry / free fork' },
    { state: 'frontier', label: 'Holds one fork' },
    { state: 'compare', label: 'Waits for a fork' },
    { state: 'active', label: 'Eating' },
    { state: 'found', label: 'Has eaten' },
    { state: 'removed', label: 'Deadlock' },
  ],
  help: 'Circles are philosophers, boxes are forks. A solid line shows who holds a fork, a dashed line who waits for it. The order of turns is repeated until everybody has eaten; "1, 2, 3" means one small step each.',
  fields: [
    {
      id: 'plan',
      label: 'Rule',
      kind: 'select',
      default: 'left',
      options: [
        { id: 'left', label: 'Left fork first' },
        { id: 'order', label: 'Smaller number first' },
        { id: 'waiter', label: 'Ask a waiter' },
        { id: 'both', label: 'Both forks or none' },
      ],
    },
    { id: 'n', label: 'Philosophers', kind: 'number', default: '5', min: 2, max: 7 },
    { id: 'turns', label: 'Order of turns', kind: 'text', default: '1, 2, 3, 4, 5' },
  ],
  examples: [
    { label: 'Way out 1: number the forks', values: { plan: 'order' } },
    { label: 'Way out 2: a waiter', values: { plan: 'waiter' } },
    { label: 'Way out 3: both or none', values: { plan: 'both' } },
    { label: 'Deadlock avoided by luck', values: { turns: '1, 1, 2, 3, 4, 5' } },
  ],
  code: (v) => CODE[v['plan'] as Plan],
  random: (rand, v) => {
    const n = Math.min(7, Math.max(2, Number(v['n']) || 5));
    return { turns: Array.from({ length: n + 3 }, () => randomInt(rand, 1, n)).join(', ') };
  },
  run: (v) => {
    const plan = v['plan'] as Plan;
    const n = parseOneInt(v['n'], 'the number of philosophers', 2, 7);
    const cycle = parseInts(v['turns'], { what: 'turns', maxCount: 20, lo: 1, hi: n }).map(
      (x) => x - 1,
    );
    // nobody may be forgotten
    for (let i = 0; i < n; i++) if (!cycle.includes(i)) cycle.push(i);

    const phase: Phase[] = Array.from({ length: n }, () => 'hungry');
    /** Philosopher who holds fork i; fork i lies to the left of philosopher i. */
    const holder: number[] = Array.from({ length: n }, () => -1);
    const wants = new Map<number, number[]>();
    let who = -1;
    let stuck = false;
    const ate: number[] = [];
    const P = (i: number) => `P${i + 1}`;
    const F = (i: number) => `F${i + 1}`;
    const forks = (i: number): readonly [number, number] => {
      const pair: [number, number] = [i, (i + 1) % n];
      return plan === 'order' ? [Math.min(...pair), Math.max(...pair)] : pair;
    };
    const seated = () => new Set(holder.filter((h) => h >= 0)).size;

    const spot = (slot: number, r = RING) => {
      const angle = (slot / n) * 2 * Math.PI - Math.PI / 2;
      return { x: Math.round(r * Math.cos(angle)), y: Math.round(r * Math.sin(angle)) };
    };
    const t = new SceneTracer(() => {
      const nodes: GraphNodeDatum[] = [];
      const edges: GraphEdgeDatum[] = [];
      for (let i = 0; i < n; i++) {
        const waits = wants.has(i);
        nodes.push({
          id: P(i),
          ...spot(i),
          label: P(i),
          sub: phase[i] === 'eating' ? 'eating' : phase[i] === 'full' ? 'done' : undefined,
          badge: i === who ? 'turn' : undefined,
          state: stuck
            ? 'removed'
            : phase[i] === 'full'
              ? 'found'
              : phase[i] === 'eating'
                ? 'active'
                : waits
                  ? 'compare'
                  : phase[i] === 'one fork'
                    ? 'frontier'
                    : 'default',
        });
        nodes.push({
          id: F(i),
          ...spot(i - 0.5, RING * 0.62),
          label: F(i),
          shape: 'rect',
          width: 34,
          state: holder[i] < 0 ? 'default' : 'visited',
        });
        if (holder[i] >= 0)
          edges.push({ id: `${F(i)} held`, from: F(i), to: P(holder[i]), state: 'active' });
        for (const f of wants.get(i) ?? [])
          edges.push({
            id: `${P(i)} wants ${F(f)}`,
            from: P(i),
            to: F(f),
            dashed: true,
            state: stuck ? 'removed' : 'compare',
          });
      }
      return {
        chips: [
          { label: 'eating', value: phase.filter((p) => p === 'eating').length },
          { label: 'have eaten', value: `${ate.length} of ${n}` },
        ],
        panels: [graphPanel('table', nodes, edges, 22)],
      };
    });
    const vars = () => ({
      'have eaten': ate.map(P).join(', ') || '–',
      'forks in use': holder.filter((h) => h >= 0).length,
    });
    t.snap(
      `Goal: ${n} philosophers sit around a table with ${n} forks, and everybody needs the two forks next to them to eat. ${
        {
          left: 'The simple rule: first the left fork, then the right one.',
          order: 'The forks have numbers, and everybody takes the smaller number first.',
          waiter: `A waiter lets at most ${n - 1} of them hold forks at the same time.`,
          both: 'Nobody takes a single fork: it is both or none.',
        }[plan]
      }`,
      0,
      vars(),
    );

    /** One small step of philosopher `i`; false when nothing could be done. */
    const step = (i: number): boolean => {
      const [a, b] = forks(i);
      wants.delete(i);
      if (phase[i] === 'eating') {
        holder[a] = holder[b] = -1;
        phase[i] = 'full';
        ate.push(i);
        t.snap(`${P(i)} has finished and puts ${F(a)} and ${F(b)} down.`, 4, vars());
        return true;
      }
      if (plan === 'both') {
        const busy = [a, b].filter((f) => holder[f] >= 0);
        if (busy.length) {
          wants.set(i, busy);
          t.snap(
            `${P(i)} needs ${F(a)} and ${F(b)}, but ${busy.map((f) => `${P(holder[f])} has ${F(f)}`).join(' and ')}. ${P(i)} takes nothing and blocks nobody.`,
            1,
            vars(),
          );
          return false;
        }
        holder[a] = holder[b] = i;
        phase[i] = 'eating';
        t.snap(
          `Both ${F(a)} and ${F(b)} are free: ${P(i)} takes them together and eats.`,
          2,
          vars(),
        );
        return true;
      }
      const first = phase[i] === 'hungry';
      if (first && plan === 'waiter' && seated() >= n - 1) {
        wants.set(i, []);
        t.snap(
          `${P(i)} asks the waiter. ${n - 1} philosophers already hold forks, so ${P(i)} has to wait. That way one fork always stays free for somebody.`,
          1,
          vars(),
        );
        return false;
      }
      const f = first ? a : b;
      if (holder[f] >= 0) {
        wants.set(i, [f]);
        t.snap(
          `${P(i)} wants ${F(f)}, but ${P(holder[f])} has it. ${first ? `${P(i)} waits with empty hands.` : `${P(i)} waits and keeps ${F(a)}.`}`,
          first ? 1 : 2,
          vars(),
        );
        return false;
      }
      holder[f] = i;
      phase[i] = first ? 'one fork' : 'eating';
      t.snap(
        first
          ? `${P(i)} takes ${F(f)}.`
          : `${P(i)} takes ${F(f)} too. With two forks ${P(i)} can eat.`,
        first ? 1 : 3,
        vars(),
      );
      return true;
    };
    while (ate.length < n && !stuck) {
      let moved = false;
      for (const i of cycle) {
        if (phase[i] === 'full') continue;
        who = i;
        moved = step(i) || moved;
      }
      stuck = !moved;
    }
    who = -1;
    return t.finish(
      stuck
        ? `Deadlock: everybody holds one fork and waits for the neighbour's. The circle of waiting ${[
            ...wants.keys(),
          ]
            .sort((x, y) => x - y)
            .map(P)
            .join(' → ')} → ${P(0)} never ends. Choose another rule to see three ways out.`
        : `Everybody has eaten, in the order ${ate.map(P).join(', ')}. ${
            {
              left: 'No deadlock this time, but only thanks to the order of turns. If all take their left fork at once, everybody waits forever.',
              order:
                'A circle of waiting is impossible: somebody in it would have to wait for a smaller number than the one they hold.',
              waiter: `With at most ${n - 1} philosophers for ${plural(n, 'fork')}, at least one of them can always get two.`,
              both: 'Nobody holds a fork while waiting for another, so a circle of waiting cannot form. But an unlucky philosopher may wait for long.',
            }[plan]
          }`,
      -1,
      { deadlock: stuck, order: ate.map(P).join(' ') || '–' },
    );
  },
};
