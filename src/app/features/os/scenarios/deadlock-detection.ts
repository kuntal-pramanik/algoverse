import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, graphPanel, plural } from '../../../ui/scene-view/scene';

type Edge = readonly [from: string, to: string];

function parseEdges(text: string | undefined): Edge[] {
  const tokens = (text ?? '')
    .toUpperCase()
    .replace(/\s*(->|→|>)\s*/g, '>')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (!tokens.length) throw new InputError('Enter some arrows first, e.g. R1>P1, P1>R2.');
  if (tokens.length > 20) throw new InputError('Please use at most 20 arrows.');
  const edges = tokens.map((x): Edge => {
    const m = /^([PR][1-9])>([PR][1-9])$/.exec(x);
    if (!m || m[1][0] === m[2][0])
      throw new InputError(`"${x}" is not clear. Write P1>R1 (P1 wants R1) or R1>P1 (P1 has R1).`);
    return [m[1], m[2]];
  });
  if (new Set(edges.map(String)).size !== edges.length)
    throw new InputError('One of the arrows is there twice.');
  const held = new Map<string, string>();
  for (const [from, to] of edges) {
    if (from[0] !== 'R') continue;
    if (held.has(from))
      throw new InputError(
        `${from} cannot belong to both ${held.get(from)} and ${to}: every resource exists once.`,
      );
    held.set(from, to);
  }
  const own = edges.find(([from, to]) => from[0] === 'P' && held.get(to) === from);
  if (own) throw new InputError(`${own[0]} already has ${own[1]}, so it cannot wait for it.`);
  return edges;
}

export const DEADLOCK_DETECTION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'deadlock-detection',
  legend: [
    { state: 'active', label: 'Current' },
    { state: 'frontier', label: 'On the current path' },
    { state: 'visited', label: 'Checked, no cycle' },
    { state: 'removed', label: 'Deadlock cycle' },
  ],
  help: 'Circles are processes, boxes are resources that exist once. P1>R1 means "P1 waits for R1", R1>P1 means "R1 belongs to P1".',
  fields: [
    {
      id: 'edges',
      label: 'Arrows',
      kind: 'text',
      default: 'P4>R1, R1>P1, P1>R2, R2>P2, P2>R3, R3>P3, P3>R1',
    },
  ],
  examples: [
    {
      label: 'A long queue, no deadlock',
      values: { edges: 'R1>P1, P2>R1, R2>P2, P3>R2, R3>P3, P4>R3' },
    },
    {
      label: 'Two processes block each other',
      values: { edges: 'R1>P1, P1>R2, R2>P2, P2>R1, R3>P3' },
    },
  ],
  code: () => [
    'for each process p that is not checked: visit(p)',
    'visit(x): put x on the path',
    '  for each arrow x → y',
    '    if y is on the path: cycle found, deadlock',
    '    if y is not checked: visit(y)',
    '  take x off the path; x is checked',
    'no cycle: no deadlock',
  ],
  random: (rand) => {
    const edges: string[] = [];
    for (let r = 1; r <= 4; r++) {
      const owner = randomInt(rand, 1, 4);
      edges.push(`R${r}>P${owner}`);
      const other = ((owner + randomInt(rand, 0, 2)) % 4) + 1;
      if (other !== owner) edges.push(`P${other}>R${r}`);
    }
    return { edges: edges.join(', ') };
  },
  run: (v) => {
    const edges = parseEdges(v['edges']);
    const names = [...new Set(edges.flat())];
    const next = (x: string) => edges.filter(([from]) => from === x).map(([, to]) => to);
    const path: string[] = [];
    const checked = new Set<string>();
    let cycle: string[] = [];
    let current = '';
    let looking = '';
    let steps = 0;
    const R = Math.max(105, names.length * 22);
    const spot = (i: number) => {
      const a = (i / names.length) * 2 * Math.PI - Math.PI / 2;
      return { x: Math.round(R * Math.cos(a)), y: Math.round(R * 0.8 * Math.sin(a)) };
    };
    const inCycle = (from: string, to: string) =>
      cycle.some((x, i) => x === from && cycle[(i + 1) % cycle.length] === to);
    const t = new SceneTracer(() => ({
      chips: [{ label: 'arrows followed', value: steps }],
      panels: [
        graphPanel(
          'who has what, who waits for what',
          names.map((x, i) => ({
            id: x,
            ...spot(i),
            label: x,
            shape: x[0] === 'R' ? 'rect' : 'circle',
            width: 46,
            state: cycle.includes(x)
              ? 'removed'
              : x === current
                ? 'active'
                : path.includes(x)
                  ? 'frontier'
                  : checked.has(x)
                    ? 'visited'
                    : 'default',
          })),
          edges.map(([from, to]) => {
            const id = `${from}>${to}`;
            let state: VisualState = 'default';
            if (inCycle(from, to)) state = 'removed';
            else if (id === looking) state = 'active';
            return { id, from, to, directed: true, dashed: from[0] === 'P', state };
          }),
        ),
        cellsPanel(
          'current path',
          path,
          Object.fromEntries(path.map((x, i) => [i, cycle.includes(x) ? 'removed' : 'frontier'])),
        ),
      ],
    }));
    const vars = () => ({ path: path.join(' → ') || '–', checked: checked.size });
    const arrow = (x: string, y: string) =>
      x[0] === 'P' ? `${x} waits for ${y}` : `${x} belongs to ${y}`;
    t.snap(
      'Goal: find out whether some processes wait for each other in a circle. Follow the arrows: a process waits for a resource, and the resource belongs to a process. If we come back to a place on our path, nobody in that circle can ever go on.',
      -1,
      vars(),
    );
    const visit = (x: string): boolean => {
      path.push(x);
      current = x;
      looking = '';
      const out = next(x);
      t.snap(
        `Visit ${x} and put it on the path. ${out.length ? `It has ${plural(out.length, 'arrow')}: ${out.join(', ')}.` : x[0] === 'P' ? 'It waits for nothing, so it can finish.' : 'It is free.'}`,
        1,
        vars(),
      );
      for (const y of out) {
        steps++;
        looking = `${x}>${y}`;
        if (path.includes(y)) {
          cycle = path.slice(path.indexOf(y));
          t.snap(
            `${arrow(x, y)}, and ${y} is already on the path. The circle is closed!`,
            3,
            vars(),
          );
          return true;
        }
        if (checked.has(y)) {
          t.snap(`${arrow(x, y)}. ${y} was checked before and leads to no circle.`, 4, vars());
          continue;
        }
        t.snap(`${arrow(x, y)}. Follow the arrow.`, 4, vars());
        if (visit(y)) return true;
        current = x;
      }
      path.pop();
      checked.add(x);
      current = path.at(-1) ?? '';
      looking = '';
      t.snap(
        `Every arrow of ${x} is done: no circle goes through ${x}. Take it off the path.`,
        5,
        vars(),
      );
      return false;
    };
    for (const p of names.filter((x) => x[0] === 'P').sort()) {
      if (checked.has(p)) continue;
      t.snap(`${p} is not checked yet, so start there.`, 0, vars());
      if (visit(p)) break;
    }
    current = looking = '';
    const stuck = cycle.filter((x) => x[0] === 'P').sort();
    // everybody who waits, directly or not, for someone in the circle
    const victims = new Set(cycle);
    for (let grew = cycle.length > 0; grew;) {
      grew = false;
      for (const [from, to] of edges)
        if (victims.has(to) && !victims.has(from)) {
          victims.add(from);
          grew = true;
        }
    }
    const also = [...victims].filter((x) => x[0] === 'P' && !stuck.includes(x)).sort();
    return t.finish(
      stuck.length
        ? `Deadlock: ${cycle.join(' → ')} → ${cycle[0]}. ${stuck.join(', ')} block each other${also.length ? `, and ${also.join(', ')} ${also.length > 1 ? 'wait' : 'waits'} behind them` : ''}. The system must stop one of them, for example ${stuck[0]}, and take its resources away.`
        : `No circle, so no deadlock. ${plural(steps, 'arrow')} followed. Somebody can always finish, give back the resources and let the next one go on.`,
      stuck.length ? 3 : 6,
      { deadlock: stuck.length > 0, processes: stuck.join(' ') || '–' },
    );
  },
};
