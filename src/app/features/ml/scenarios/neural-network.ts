import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { PlanePoint, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { SceneTracer, graphPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { fmt, parseDecimal } from './numbers';

/** The four inputs with the target of each gate. */
export const GATES: Readonly<Record<string, readonly number[]>> = {
  and: [0, 0, 0, 1],
  or: [0, 1, 1, 1],
  xor: [0, 1, 1, 0],
};
/** Training order: (0,1), (1,0), (0,0), (1,1). */
export const INPUTS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, 0],
  [1, 1],
];
const TARGET_INDEX = [1, 2, 0, 3];
export const targetOf = (gate: string, i: number): number => GATES[gate][TARGET_INDEX[i]];

/** The perceptron gives up after this many passes. */
export const PERCEPTRON_EPOCHS = 30;
const CHECKPOINTS = 16;

const CODE_PERCEPTRON = [
  'weights w₁, w₂ and bias b start small and random',
  'for every example (x₁, x₂) with target t:',
  '  out = 1 if w₁·x₁ + w₂·x₂ + b > 0, else 0',
  '  error = t − out',
  '  w₁ += η·error·x₁;  w₂ += η·error·x₂;  b += η·error',
  'repeat passes until one pass makes no mistake',
];
const CODE_NETWORK = [
  'weights start small and random; σ(z) = 1 / (1 + e^(−z))',
  'forward: hᵢ = σ(wᵢ₁·x₁ + wᵢ₂·x₂ + bᵢ)  for the 2 hidden neurons',
  'forward: out = σ(v₁·h₁ + v₂·h₂ + c)',
  'backward: δ = (out − t) · out · (1 − out)',
  'backward: δᵢ = δ · vᵢ · hᵢ · (1 − hᵢ)',
  'update: every weight −= η · δ · (its input);  repeat for every example and pass',
];

export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/** Small starting weights in [−1, 1], two decimals. */
export function startWeights(seed: number, count: number): number[] {
  const r = seededRandom(seed);
  return Array.from({ length: count }, () => Math.round((r() * 2 - 1) * 100) / 100);
}

/** 2-2-1 network weights: w[hidden][input], hidden biases, output weights and bias. */
export interface Net {
  w: [[number, number], [number, number]];
  bh: [number, number];
  v: [number, number];
  c: number;
}

export function makeNet(seed: number): Net {
  const s = startWeights(seed, 9);
  return {
    w: [
      [s[0], s[1]],
      [s[2], s[3]],
    ],
    bh: [s[4], s[5]],
    v: [s[6], s[7]],
    c: s[8],
  };
}

export function forward(n: Net, [a, b]: readonly [number, number]) {
  const z = [0, 1].map((j) => n.w[j][0] * a + n.w[j][1] * b + n.bh[j]);
  const h = z.map(sigmoid);
  const zo = n.v[0] * h[0] + n.v[1] * h[1] + n.c;
  return { z, h, zo, out: sigmoid(zo) };
}

/** One backpropagation step on one example; returns the numbers it used. */
export function backprop(n: Net, x: readonly [number, number], t: number, rate: number) {
  const f = forward(n, x);
  const d = (f.out - t) * f.out * (1 - f.out);
  const dh = [0, 1].map((j) => d * n.v[j] * f.h[j] * (1 - f.h[j]));
  for (const j of [0, 1]) {
    n.v[j] -= rate * d * f.h[j];
    n.w[j][0] -= rate * dh[j] * x[0];
    n.w[j][1] -= rate * dh[j] * x[1];
    n.bh[j] -= rate * dh[j];
  }
  n.c -= rate * d;
  return { ...f, d, dh };
}

/** Trains a fresh network and returns its outputs on the four inputs, in training order. */
export function trainNet(gate: string, seed: number, rate: number, epochs: number): number[] {
  const n = makeNet(seed);
  for (let e = 0; e < epochs; e++)
    INPUTS.forEach((x, i) => backprop(n, x, targetOf(gate, i), rate));
  return INPUTS.map((x) => forward(n, x).out);
}

/** Plane position of an input bit. */
const at = (bit: number) => 20 + 60 * bit;

/** The line w₁x + w₂y + b = 0 cut to the visible square (inputs −1/3 … 4/3). */
function boundary(w1: number, w2: number, b: number): PlaneSegment | null {
  const pts: [number, number][] = [];
  const lo = -1 / 3;
  const hi = 4 / 3;
  if (Math.abs(w2) > 1e-9)
    for (const x of [lo, hi]) {
      const y = -(w1 * x + b) / w2;
      if (y >= lo && y <= hi) pts.push([x, y]);
    }
  if (Math.abs(w1) > 1e-9)
    for (const y of [lo, hi]) {
      const x = -(w2 * y + b) / w1;
      if (x > lo && x < hi) pts.push([x, y]);
    }
  if (pts.length < 2) return null;
  const [p, q] = pts;
  return {
    id: 'boundary',
    x1: at(p[0]),
    y1: at(p[1]),
    x2: at(q[0]),
    y2: at(q[1]),
    state: 'active',
  };
}

const sx = (x: readonly [number, number]) => `(${x[0]},${x[1]})`;

function runPerceptron(gate: string, rate: number, seed: number) {
  const s = startWeights(seed, 3);
  let [w1, w2, b] = s;
  let current = -1;
  let wrong = new Set<number>();
  let epoch = 0;
  const outOf = (x: readonly [number, number]) => (w1 * x[0] + w2 * x[1] + b > 0 ? 1 : 0);
  const t = new SceneTracer(() => {
    const nodes: GraphNodeDatum[] = [
      {
        id: 'x1',
        x: 60,
        y: 50,
        label: 'x₁',
        state: current >= 0 ? 'visited' : undefined,
        badge: current >= 0 ? String(INPUTS[current][0]) : undefined,
      },
      {
        id: 'x2',
        x: 60,
        y: 170,
        label: 'x₂',
        state: current >= 0 ? 'visited' : undefined,
        badge: current >= 0 ? String(INPUTS[current][1]) : undefined,
      },
      {
        id: 'out',
        x: 260,
        y: 110,
        label: 'out',
        sub: `b = ${fmt(b, 2)}`,
        state: current >= 0 ? 'active' : undefined,
        badge: current >= 0 ? String(outOf(INPUTS[current])) : undefined,
      },
    ];
    const edges: GraphEdgeDatum[] = [
      { id: 'e1', from: 'x1', to: 'out', label: fmt(w1, 2), directed: true },
      { id: 'e2', from: 'x2', to: 'out', label: fmt(w2, 2), directed: true },
    ];
    const line = boundary(w1, w2, b);
    const points: PlanePoint[] = INPUTS.map((x, i) => ({
      id: `p${i}`,
      x: at(x[0]),
      y: at(x[1]),
      label: `${sx(x)} → ${targetOf(gate, i)}`,
      state: (i === current
        ? 'active'
        : wrong.has(i)
          ? 'swap'
          : targetOf(gate, i)
            ? 'found'
            : 'muted') as VisualState,
    }));
    return {
      chips: [
        { label: 'pass', value: epoch },
        { label: 'w₁', value: fmt(w1, 2) },
        { label: 'w₂', value: fmt(w2, 2) },
        { label: 'b', value: fmt(b, 2) },
      ],
      panels: [
        graphPanel('perceptron (weights on the arrows)', nodes, edges, 22),
        {
          kind: 'plane',
          label: 'inputs and the line where the output flips',
          points,
          segments: line ? [line] : [],
        },
        matrixPanel(
          'truth table',
          INPUTS.map((x, i) => [x[0], x[1], targetOf(gate, i), outOf(x)]),
          (r, c) =>
            r === current
              ? 'active'
              : c === 3
                ? outOf(INPUTS[r]) === targetOf(gate, r)
                  ? 'sorted'
                  : 'swap'
                : undefined,
          { cols: ['x₁', 'x₂', 'target', 'out'] },
        ),
      ],
    };
  });
  t.snap(
    `Goal: teach one artificial neuron, a perceptron, the ${gate.toUpperCase()} gate from its four examples. The neuron adds up its inputs times their weights plus a bias and says 1 if the sum is above 0. Geometrically it draws one straight line and says 1 on one side. Each mistake nudges the weights a little (η = ${rate}) towards the right answer.`,
    -1,
    { gate: gate.toUpperCase(), rate },
  );
  t.snap(
    `Start with random weights (seed ${seed}): w₁ = ${fmt(w1, 2)}, w₂ = ${fmt(w2, 2)}, b = ${fmt(b, 2)}. ${plural(INPUTS.filter((x, i) => outOf(x) !== targetOf(gate, i)).length, 'example')} of 4 ${INPUTS.filter((x, i) => outOf(x) !== targetOf(gate, i)).length === 1 ? 'is' : 'are'} wrong so far.`,
    0,
    { w1, w2, b },
  );
  let updates = 0;
  let clean = false;
  for (epoch = 1; epoch <= PERCEPTRON_EPOCHS && !clean; epoch++) {
    wrong = new Set();
    for (current = 0; current < 4; current++) {
      const x = INPUTS[current];
      const target = targetOf(gate, current);
      const sum = w1 * x[0] + w2 * x[1] + b;
      const out = sum > 0 ? 1 : 0;
      const err = target - out;
      if (err) {
        wrong.add(current);
        updates++;
        const before = [w1, w2, b];
        w1 += rate * err * x[0];
        w2 += rate * err * x[1];
        b += rate * err;
        t.snap(
          `Pass ${epoch}, ${sx(x)}: sum = ${fmt(before[0], 2)}·${x[0]} + ${fmt(before[1], 2)}·${x[1]} + ${fmt(before[2], 2)} = ${fmt(sum, 2)} → out ${out}, but the target is ${target}: error ${err > 0 ? '+1' : '−1'}. ${err > 0 ? 'Raise' : 'Lower'} the weights of the active inputs and the bias: w₁ = ${fmt(w1, 2)}, w₂ = ${fmt(w2, 2)}, b = ${fmt(b, 2)}. The line moves.`,
          4,
          { pass: epoch, sum: fmt(sum, 2), out, target, error: err },
        );
      } else
        t.snap(
          `Pass ${epoch}, ${sx(x)}: sum = ${fmt(sum, 2)} → out ${out}, target ${target}. Correct, so nothing changes.`,
          2,
          { pass: epoch, sum: fmt(sum, 2), out, target, error: 0 },
        );
    }
    current = -1;
    clean = wrong.size === 0;
    t.snap(
      clean
        ? `Pass ${epoch} made no mistake: the line now separates the 1s from the 0s. Training is done.`
        : `Pass ${epoch} made ${plural(wrong.size, 'mistake')}; go through the examples again.`,
      5,
      { pass: epoch, mistakes: wrong.size },
    );
    if (clean) break;
  }
  epoch = Math.min(epoch, PERCEPTRON_EPOCHS);
  wrong = new Set();
  const correct = INPUTS.filter((x, i) => outOf(x) === targetOf(gate, i)).length;
  return t.finish(
    clean
      ? `Learnt ${gate.toUpperCase()} in ${plural(epoch, 'pass', 'passes')} with ${plural(updates, 'update')}: w₁ = ${fmt(w1, 2)}, w₂ = ${fmt(w2, 2)}, b = ${fmt(b, 2)}. The perceptron convergence theorem promises this whenever one straight line can separate the two classes.`
      : `After ${PERCEPTRON_EPOCHS} passes and ${plural(updates, 'update')} the perceptron still gets ${correct} of 4 right. ${gate === 'xor' ? 'XOR cannot be learnt by one neuron: (0,1) and (1,0) must be on one side, (0,0) and (1,1) on the other, and no single straight line does that. The weights just go round in circles – the problem that stalled neural networks in 1969. A hidden layer fixes it.' : 'Try more passes or a different learning rate.'}`,
    5,
    { gate: gate.toUpperCase(), passes: epoch, updates, correct, learnt: clean },
  );
}

function runNetwork(gate: string, rate: number, seed: number, epochs: number) {
  const n = makeNet(seed);
  let x: readonly [number, number] | null = null;
  let f: ReturnType<typeof forward> | null = null;
  let deltas: { d: number; dh: number[] } | null = null;
  let hot = new Set<string>();
  let epoch = 0;
  const loss = () =>
    INPUTS.reduce((s, xi, i) => s + (forward(n, xi).out - targetOf(gate, i)) ** 2, 0) / 4;
  const t = new SceneTracer(() => {
    const look = (id: string): VisualState | undefined =>
      hot.has(id) ? 'active' : f ? 'visited' : undefined;
    const nodes: GraphNodeDatum[] = [
      {
        id: 'x1',
        x: 50,
        y: 50,
        label: 'x₁',
        badge: x ? String(x[0]) : undefined,
        state: look('x1'),
      },
      {
        id: 'x2',
        x: 50,
        y: 190,
        label: 'x₂',
        badge: x ? String(x[1]) : undefined,
        state: look('x2'),
      },
      {
        id: 'h1',
        x: 230,
        y: 50,
        label: 'h₁',
        sub: `b = ${fmt(n.bh[0], 2)}`,
        badge: f ? fmt(f.h[0], 2) : undefined,
        state: look('h1'),
      },
      {
        id: 'h2',
        x: 230,
        y: 190,
        label: 'h₂',
        sub: `b = ${fmt(n.bh[1], 2)}`,
        badge: f ? fmt(f.h[1], 2) : undefined,
        state: look('h2'),
      },
      {
        id: 'o',
        x: 410,
        y: 120,
        label: 'out',
        sub: `c = ${fmt(n.c, 2)}`,
        badge: f ? fmt(f.out, 2) : undefined,
        state: look('o'),
      },
    ];
    const edge = (id: string, from: string, to: string, w: number): GraphEdgeDatum => ({
      id,
      from,
      to,
      label: fmt(w, 2),
      directed: true,
      state: hot.has(id) ? 'compare' : undefined,
    });
    const edges = [
      edge('a11', 'x1', 'h1', n.w[0][0]),
      edge('a12', 'x2', 'h1', n.w[0][1]),
      edge('a21', 'x1', 'h2', n.w[1][0]),
      edge('a22', 'x2', 'h2', n.w[1][1]),
      edge('v1', 'h1', 'o', n.v[0]),
      edge('v2', 'h2', 'o', n.v[1]),
    ];
    const outs = INPUTS.map((xi) => forward(n, xi).out);
    return {
      chips: [
        { label: 'pass', value: epoch },
        { label: 'loss (MSE)', value: fmt(loss(), 4) },
        { label: 'η', value: rate },
        ...(deltas ? [{ label: 'δ out', value: fmt(deltas.d, 4) }] : []),
      ],
      panels: [
        graphPanel('2-2-1 network (weights on the arrows, values in the pills)', nodes, edges, 22),
        matrixPanel(
          'truth table',
          INPUTS.map((xi, i) => [
            xi[0],
            xi[1],
            targetOf(gate, i),
            fmt(outs[i], 3),
            Math.round(outs[i]),
          ]),
          (r, c) =>
            x && INPUTS[r] === x
              ? 'active'
              : c === 4
                ? Math.round(outs[r]) === targetOf(gate, r)
                  ? 'sorted'
                  : 'swap'
                : undefined,
          { cols: ['x₁', 'x₂', 'target', 'out', 'rounded'] },
        ),
      ],
    };
  });
  t.snap(
    `Goal: teach a tiny neural network ${gate.toUpperCase()}${gate === 'xor' ? ' – the gate a single neuron cannot learn' : ''}. Two hidden neurons each draw their own line; the output neuron combines them. Every neuron uses the smooth S-curve σ instead of a hard 0/1 step, so we can ask "how much would the error change if this weight moved a bit?" – that is backpropagation. η = ${rate}, ${plural(epochs, 'pass', 'passes')} over the 4 examples.`,
    -1,
    { gate: gate.toUpperCase(), rate, epochs },
  );
  t.snap(
    `Random start (seed ${seed}): all 9 weights and biases are between −1 and 1. The outputs are all near 0.5 – the network knows nothing yet. Loss (mean squared error) = ${fmt(loss(), 4)}.`,
    0,
    { loss: fmt(loss(), 4) },
  );
  // walk through the very first update number by number
  x = INPUTS[0];
  const target = targetOf(gate, 0);
  f = forward(n, x);
  hot = new Set(['x1', 'x2', 'h1', 'h2', 'a11', 'a12', 'a21', 'a22']);
  t.snap(
    `Forward, example ${sx(x)} (target ${target}): h₁ = σ(${fmt(n.w[0][0], 2)}·${x[0]} + ${fmt(n.w[0][1], 2)}·${x[1]} + ${fmt(n.bh[0], 2)}) = σ(${fmt(f.z[0], 3)}) = ${fmt(f.h[0], 3)}; h₂ = σ(${fmt(f.z[1], 3)}) = ${fmt(f.h[1], 3)}.`,
    1,
    { 'z₁': fmt(f.z[0], 3), 'h₁': fmt(f.h[0], 3), 'z₂': fmt(f.z[1], 3), 'h₂': fmt(f.h[1], 3) },
  );
  hot = new Set(['h1', 'h2', 'o', 'v1', 'v2']);
  t.snap(
    `Forward, output: out = σ(${fmt(n.v[0], 2)}·${fmt(f.h[0], 3)} + ${fmt(n.v[1], 2)}·${fmt(f.h[1], 3)} + ${fmt(n.c, 2)}) = σ(${fmt(f.zo, 3)}) = ${fmt(f.out, 3)}. The target is ${target}, so the error is ${fmt(f.out - target, 3)}.`,
    2,
    { zo: fmt(f.zo, 3), out: fmt(f.out, 3), target },
  );
  const old: Net = { w: [[...n.w[0]], [...n.w[1]]], bh: [...n.bh], v: [...n.v], c: n.c };
  const bp = backprop(n, x, target, rate);
  // show the deltas with the old weights first
  const fresh = { w: n.w, bh: n.bh, v: n.v, c: n.c };
  Object.assign(n, old);
  deltas = { d: bp.d, dh: bp.dh };
  hot = new Set(['o']);
  t.snap(
    `Backward, output: δ = (out − t) · out · (1 − out) = ${fmt(f.out - target, 3)} · ${fmt(f.out, 3)} · ${fmt(1 - f.out, 3)} = ${fmt(bp.d, 4)}. The last two factors are the slope of σ: a neuron that is very sure (near 0 or 1) learns slowly.`,
    3,
    { δ: fmt(bp.d, 4) },
  );
  hot = new Set(['h1', 'h2', 'v1', 'v2']);
  t.snap(
    `Backward, hidden: each hidden neuron gets its share of the blame through its weight: δ₁ = ${fmt(bp.d, 4)} · ${fmt(n.v[0], 2)} · ${fmt(f.h[0], 3)} · ${fmt(1 - f.h[0], 3)} = ${fmt(bp.dh[0], 4)}, δ₂ = ${fmt(bp.d, 4)} · ${fmt(n.v[1], 2)} · ${fmt(f.h[1], 3)} · ${fmt(1 - f.h[1], 3)} = ${fmt(bp.dh[1], 4)}.`,
    4,
    { 'δ₁': fmt(bp.dh[0], 4), 'δ₂': fmt(bp.dh[1], 4) },
  );
  Object.assign(n, fresh);
  hot = new Set(['a11', 'a12', 'a21', 'a22', 'v1', 'v2']);
  t.snap(
    `Update: every weight moves by −η · δ · (its input). For example v₁ = ${fmt(old.v[0], 3)} − ${rate} · ${fmt(bp.d, 4)} · ${fmt(f.h[0], 3)} = ${fmt(n.v[0], 3)}, and w₁₁ = ${fmt(old.w[0][0], 3)} − ${rate} · ${fmt(bp.dh[0], 4)} · ${x[0]} = ${fmt(n.w[0][0], 3)}${x[0] === 0 ? ' (input 0: unchanged)' : ''}. Tiny changes – learning needs many repetitions.`,
    5,
    { 'v₁': fmt(n.v[0], 3), 'w₁₁': fmt(n.w[0][0], 3) },
  );
  // the rest of the first pass, then checkpoints
  INPUTS.slice(1).forEach((xi, i) => backprop(n, xi, targetOf(gate, i + 1), rate));
  epoch = 1;
  x = null;
  f = null;
  deltas = null;
  hot = new Set();
  const losses = [loss()];
  t.snap(
    `The other 3 examples are handled the same way – pass 1 is done. Loss = ${fmt(loss(), 4)}. Now the same forward–backward–update cycle runs ${plural(epochs - 1, 'more pass', 'more passes')}; we look in at a few of them.`,
    5,
    { pass: 1, loss: fmt(loss(), 4) },
  );
  const every = Math.max(1, Math.ceil((epochs - 1) / CHECKPOINTS));
  for (epoch = 2; epoch <= epochs; epoch++) {
    INPUTS.forEach((xi, i) => backprop(n, xi, targetOf(gate, i), rate));
    if ((epoch - 1) % every && epoch !== epochs) continue;
    const l = loss();
    const right = INPUTS.filter(
      (xi, i) => Math.round(forward(n, xi).out) === targetOf(gate, i),
    ).length;
    t.snap(
      `After pass ${epoch}: loss ${fmt(losses[losses.length - 1], 4)} → ${fmt(l, 4)}, ${right} of 4 rounded outputs right.${right === 4 && l > 0.05 ? ' Right already, but not yet confident.' : ''}`,
      5,
      { pass: epoch, loss: fmt(l, 4), right },
    );
    losses.push(l);
  }
  epoch = epochs;
  const outs = INPUTS.map((xi) => forward(n, xi).out);
  const right = outs.filter((o, i) => Math.round(o) === targetOf(gate, i)).length;
  return t.finish(
    right === 4
      ? `Learnt ${gate.toUpperCase()} after ${plural(epochs, 'pass', 'passes')}: ${INPUTS.map((xi, i) => `${sx(xi)} → ${fmt(outs[i], 2)}`).join(', ')}. ${gate === 'xor' ? 'Each hidden neuron drew one line (roughly OR and AND), and the output says "OR but not AND" – exactly what one neuron alone could not do.' : 'One neuron would have been enough here, but the network finds it too.'} Loss ${fmt(loss(), 4)}.`
      : `After ${plural(epochs, 'pass', 'passes')} only ${right} of 4 outputs are right (loss ${fmt(loss(), 4)}). ${loss() > 0.1 ? 'The network is stuck in a flat spot or a local minimum – this start was unlucky. Try another seed, or more passes.' : 'It is getting there: try more passes or a larger η.'}`,
    5,
    {
      gate: gate.toUpperCase(),
      passes: epochs,
      loss: fmt(loss(), 4),
      right,
      outputs: outs.map((o) => fmt(o, 2)).join(' '),
    },
  );
}

export const NEURAL_NETWORK: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'neural-network',
  legend: [
    { state: 'active', label: 'Neuron / example being worked on' },
    { state: 'compare', label: 'Weights used in this step' },
    { state: 'found', label: 'Input whose target is 1' },
    { state: 'sorted', label: 'Correct output' },
    { state: 'swap', label: 'Wrong output' },
  ],
  fields: [
    {
      id: 'model',
      label: 'Model',
      kind: 'choice',
      default: 'perceptron',
      options: [
        { id: 'perceptron', label: 'Perceptron' },
        { id: 'network', label: '2-2-1 network' },
      ],
    },
    {
      id: 'gate',
      label: 'Gate to learn',
      kind: 'choice',
      default: 'and',
      options: [
        { id: 'and', label: 'AND' },
        { id: 'or', label: 'OR' },
        { id: 'xor', label: 'XOR' },
      ],
    },
    { id: 'rate', label: 'Learning rate η', kind: 'text', default: '0.5' },
    { id: 'epochs', label: 'Passes (network)', kind: 'number', default: '2000', min: 1, max: 5000 },
    {
      id: 'seed',
      label: 'Seed for the start weights',
      kind: 'number',
      default: '1',
      min: 1,
      max: 999,
    },
  ],
  examples: [
    { label: 'Perceptron fails on XOR', values: { model: 'perceptron', gate: 'xor' } },
    { label: 'Network learns XOR', values: { model: 'network', gate: 'xor' } },
    {
      label: 'Unlucky start',
      values: { model: 'network', gate: 'xor', seed: '2', rate: '0.5' },
    },
  ],
  help: 'The perceptron stops after a pass without mistakes, or after 30 passes. The network walks through its first update number by number and then trains for the given number of passes.',
  code: (v) => (v['model'] === 'network' ? CODE_NETWORK : CODE_PERCEPTRON),
  random: (rand, v) => ({
    ...v,
    rate: ['0.1', '0.25', '0.5', '1', '2'][randomInt(rand, 0, 4)],
    epochs: String(randomInt(rand, 50, 3000)),
    seed: String(randomInt(rand, 1, 999)),
  }),
  run: (v: FieldValues) => {
    const gate = GATES[v['gate']] ? v['gate'] : 'and';
    const rate = parseDecimal(v['rate'], 'the learning rate', 0.01, 10);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    if (v['model'] === 'network') {
      const epochs = parseOneInt(v['epochs'], 'the number of passes', 1, 5000);
      return runNetwork(gate, rate, seed, epochs);
    }
    return runPerceptron(gate, rate, seed);
  },
};
