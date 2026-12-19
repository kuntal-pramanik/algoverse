import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { PlanePoint, PlaneSegment } from '../../../ui/plane-view/plane-view';
import { BarsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { fmt, parseDecimal } from './numbers';

/** Momentum keeps this share of the last step. */
export const BETA = 0.9;
/** A parameter beyond this counts as "flew off". */
const LIMIT = 1e4;

export interface Curve {
  readonly id: string;
  readonly label: string;
  readonly f: (x: number) => number;
  readonly df: (x: number) => number;
  readonly formula: string;
  readonly slope: string;
  /** Drawn x and y ranges. */
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
  /** Where the lowest point(s) are. */
  readonly minima: readonly number[];
}

export const CURVES: readonly Curve[] = [
  {
    id: 'bowl',
    label: 'Bowl: f(x) = (x − 2)² + 1',
    f: (x) => (x - 2) ** 2 + 1,
    df: (x) => 2 * (x - 2),
    formula: '(x − 2)² + 1',
    slope: '2(x − 2)',
    x: [-5, 5],
    y: [0, 50],
    minima: [2],
  },
  {
    id: 'valley',
    label: 'Two valleys: f(x) = 0.1x⁴ − x² + 0.5x + 3',
    f: (x) => 0.1 * x ** 4 - x ** 2 + 0.5 * x + 3,
    df: (x) => 0.4 * x ** 3 - 2 * x + 0.5,
    formula: '0.1x⁴ − x² + 0.5x + 3',
    slope: '0.4x³ − 2x + 0.5',
    x: [-3.5, 3.5],
    y: [-1, 8],
    minima: [-2.35191, 2.098662],
  },
];

const CODE_CURVE = [
  'start at x₀; choose the learning rate η',
  'repeat for every step:',
  '  slope g = f′(x)  (which way is uphill, and how steep)',
  '  plain: x = x − η · g',
  '  momentum: v = β · v − η · g;  x = x + v',
  'stop after the steps, or when x flies off (η too big)',
];
const CODE_LINE = [
  'start with w = 0, b = 0; choose the learning rate η',
  'repeat for every step:',
  '  loss = MSE = average of (w·x + b − y)²',
  '  gradients: ∂w = 2·avg((w·x + b − y)·x),  ∂b = 2·avg(w·x + b − y)',
  '  plain: w = w − η·∂w, b = b − η·∂b;  momentum: v = β·v − η·∇, (w, b) += v',
  'stop after the steps, or when the loss blows up (η too big)',
];

/** Reads `0,1 1,3` points with x and y between 0 and 10. */
export function parseLinePoints(text: string | undefined): { x: number; y: number }[] {
  const parts = (text ?? '').split(/[\s;]+/).filter(Boolean);
  if (parts.length < 2) throw new InputError('Enter at least 2 points as x,y – e.g. 0,1 2,4 4,7.');
  if (parts.length > 15) throw new InputError('Please use at most 15 points.');
  const pts = parts.map((p) => {
    const m = /^(\d{1,2}(?:\.\d)?),(\d{1,2}(?:\.\d)?)$/.exec(p);
    if (!m) throw new InputError(`"${p}" is not a point. Write x,y without spaces, e.g. 2,4.5.`);
    const pt = { x: Number(m[1]), y: Number(m[2]) };
    if (pt.x > 10 || pt.y > 10) throw new InputError(`Keep x and y between 0 and 10 (${p}).`);
    return pt;
  });
  if (new Set(pts.map((p) => p.x)).size < 2)
    throw new InputError('Use at least two different x values, or no single line fits best.');
  return pts;
}

export interface Descent {
  /** Parameters after each step, starting with the start. */
  readonly path: readonly (readonly number[])[];
  readonly loss: readonly number[];
  readonly diverged: boolean;
}

/** Plain or momentum descent on any loss with a gradient. */
export function descend(
  start: readonly number[],
  loss: (p: readonly number[]) => number,
  grad: (p: readonly number[]) => number[],
  rate: number,
  steps: number,
  momentum: boolean,
): Descent {
  let p = [...start];
  let v = p.map(() => 0);
  const path = [p];
  const losses = [loss(p)];
  for (let s = 0; s < steps; s++) {
    const g = grad(p);
    if (momentum) {
      v = v.map((vi, i) => BETA * vi - rate * g[i]);
      p = p.map((pi, i) => pi + v[i]);
    } else p = p.map((pi, i) => pi - rate * g[i]);
    path.push(p);
    losses.push(loss(p));
    if (
      p.some((x) => !Number.isFinite(x) || Math.abs(x) > LIMIT) ||
      !Number.isFinite(losses.at(-1)!)
    )
      return { path, loss: losses, diverged: true };
  }
  return { path, loss: losses, diverged: false };
}

export const mse = (pts: readonly { x: number; y: number }[]) => (p: readonly number[]) =>
  pts.reduce((s, q) => s + (p[0] * q.x + p[1] - q.y) ** 2, 0) / pts.length;
export const mseGrad =
  (pts: readonly { x: number; y: number }[]) =>
  (p: readonly number[]): number[] => {
    const n = pts.length;
    const r = pts.map((q) => p[0] * q.x + p[1] - q.y);
    return [
      (2 * r.reduce((s, e, i) => s + e * pts[i].x, 0)) / n,
      (2 * r.reduce((s, e) => s + e, 0)) / n,
    ];
  };

/** Best line by least squares (for the summary and the spec). */
export function bestLine(pts: readonly { x: number; y: number }[]): [w: number, b: number] {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const w =
    pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) /
    pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return [w, my - w * mx];
}

const lossBars = (label: string, loss: readonly number[], upto: number): BarsPanel => {
  const first = Math.max(0, upto - 29);
  const shown = loss.slice(first, upto + 1);
  const top = Math.max(...shown.filter(Number.isFinite), 0.001);
  return {
    kind: 'bars',
    label,
    height: 120,
    max: Math.min(top, loss[0] * 4 || top),
    bars: shown.map((value, i) => ({
      id: first + i,
      value: Number(fmt(Math.min(value, 1e6), 3)),
      caption: String(first + i),
      state: first + i === upto ? 'active' : undefined,
    })),
  };
};

function runCurve(v: FieldValues, rate: number, steps: number, momentum: boolean) {
  const c = CURVES.find((x) => x.id === v['curve']) ?? CURVES[0];
  const x0 = parseDecimal(v['start'], 'the start x₀', -5, 5);
  const res = descend(
    [x0],
    (p) => c.f(p[0]),
    (p) => [c.df(p[0])],
    rate,
    steps,
    momentum,
  );
  const [x1, x2] = c.x;
  const [y1, y2] = c.y;
  const px = (x: number) => Math.min(100, Math.max(0, ((x - x1) / (x2 - x1)) * 100));
  const py = (y: number) => Math.min(100, Math.max(0, ((y - y1) / (y2 - y1)) * 100));
  const curve: PlaneSegment[] = Array.from({ length: 48 }, (_, i) => {
    const a = x1 + ((x2 - x1) * i) / 48;
    const b = x1 + ((x2 - x1) * (i + 1)) / 48;
    return { id: `f${i}`, x1: px(a), y1: py(c.f(a)), x2: px(b), y2: py(c.f(b)), state: 'muted' };
  });
  let at = 0;
  let vel = 0;
  const t = new SceneTracer(() => {
    const x = res.path[at][0];
    const g = c.df(x);
    const trail: PlanePoint[] = res.path.slice(Math.max(0, at - 12), at).map((p, i, arr) => ({
      id: `t${at - arr.length + i}`,
      x: px(p[0]),
      y: py(c.f(p[0])),
      state: 'visited',
    }));
    // tangent: a short piece of the line with slope g through the ball
    const span = (x2 - x1) / 10;
    const tangent: PlaneSegment = {
      id: 'tangent',
      x1: px(x - span),
      y1: py(c.f(x) - g * span),
      x2: px(x + span),
      y2: py(c.f(x) + g * span),
      state: 'compare',
      dashed: true,
    };
    const off = x < x1 || x > x2;
    return {
      chips: [
        { label: 'step', value: at },
        { label: 'x', value: fmt(x) },
        { label: 'f(x)', value: fmt(c.f(x)) },
        { label: 'η', value: rate },
      ],
      panels: [
        {
          kind: 'plane',
          label: `f(x) = ${c.formula}, x from ${x1} to ${x2}`,
          points: [
            ...trail,
            ...c.minima.map((m, i) => ({
              id: `min${i}`,
              x: px(m),
              y: py(c.f(m)),
              label: c.minima.length > 1 ? `min ${i + 1}` : 'min',
              state: 'found' as const,
            })),
            {
              id: 'ball',
              x: px(x),
              y: py(c.f(x)),
              label: off ? 'off the chart' : 'ball',
              state: 'active',
            },
          ],
          segments: off ? curve : [...curve, tangent],
        },
        lossBars('f(x) after each step (last 30)', res.loss, at),
      ],
    };
  });
  const minF = Math.min(...c.minima.map(c.f));
  t.snap(
    `Goal: find the x where f(x) = ${c.formula} is smallest, the way a ball rolls downhill. We cannot see the whole curve – only the slope where the ball is. So we take small steps against the slope: steep slope, bigger step; flat ground, tiny step. The learning rate η = ${rate} sets how far each step goes${momentum ? `, and momentum (β = ${BETA}) lets the ball keep ${BETA * 100} % of its speed` : ''}.`,
    -1,
    { x0, rate, steps },
  );
  t.snap(
    `Start at x₀ = ${fmt(x0)}: f(x₀) = ${fmt(c.f(x0))}. The slope there is f′(x₀) = ${c.slope} = ${fmt(c.df(x0))}: ${c.df(x0) > 0 ? 'uphill is to the right, so we will move left' : c.df(x0) < 0 ? 'uphill is to the left, so we will move right' : 'flat – the ball is already resting'}.`,
    0,
    { x: fmt(x0), 'f(x)': fmt(c.f(x0)), slope: fmt(c.df(x0)) },
  );
  for (at = 1; at < res.path.length; at++) {
    const prev = res.path[at - 1][0];
    const x = res.path[at][0];
    const g = c.df(prev);
    const before = vel;
    vel = x - prev;
    const off = x < x1 || x > x2;
    t.snap(
      momentum
        ? `Step ${at}: slope g = f′(${fmt(prev)}) = ${fmt(g)}. v = ${BETA} · ${fmt(before)} − ${rate} · ${fmt(g)} = ${fmt(vel)}; x = ${fmt(prev)} + ${fmt(vel)} = ${fmt(x)}. f(x) = ${fmt(c.f(x))}${c.f(x) > c.f(prev) ? ' – higher than before: the speed carried the ball past the bottom' : ''}.${off ? ' The ball has left the chart.' : ''}`
        : `Step ${at}: slope g = f′(${fmt(prev)}) = ${fmt(g)}. x = ${fmt(prev)} − ${rate} · ${fmt(g)} = ${fmt(x)}, f(x) = ${fmt(c.f(x))}${c.f(x) > c.f(prev) ? ' – higher than before: the step jumped right over the bottom' : ''}.${off ? ' The ball has left the chart.' : ''}`,
      momentum ? 4 : 3,
      { step: at, x: fmt(x), 'f(x)': fmt(c.f(x)), slope: fmt(g) },
    );
  }
  at = res.path.length - 1;
  const x = res.path[at][0];
  const near = c.minima.reduce((b, m) => (Math.abs(m - x) < Math.abs(b - x) ? m : b), c.minima[0]);
  const settled = Math.abs(x - near) < 0.05;
  const local = settled && c.f(near) > minF + 1e-9;
  return t.finish(
    res.diverged
      ? `Diverged after ${plural(at, 'step')}: x = ${fmt(x)}. With η = ${rate} every step overshoots the bottom by more than it started, so the ball flies further away each time. Choose a smaller learning rate.`
      : settled
        ? `After ${plural(at, 'step')} x = ${fmt(x)}, f(x) = ${fmt(c.f(x))}: ${local ? `the ball rests in the higher valley at x ≈ ${fmt(near, 2)}. The slope is 0 there too, so gradient descent cannot tell this is only a local minimum – the deeper valley at x ≈ ${fmt(c.minima[0], 2)} (f = ${fmt(minF)}) is never seen. A different start finds it.` : `the bottom at x = ${fmt(near, 2)} (f = ${fmt(c.f(near))}) is found.`} Too small an η crawls, too big an η overshoots or diverges.`
        : Math.abs(x - near) > Math.abs(x0 - near)
          ? `After ${plural(at, 'step')} x = ${fmt(x)}, f(x) = ${fmt(c.f(x))} – farther from the bottom at x = ${fmt(near, 2)} than the start was. With η = ${rate} each step jumps over the bottom and lands higher on the other side: the ball is diverging. Choose a smaller learning rate.`
          : `After ${plural(at, 'step')} x = ${fmt(x)}, f(x) = ${fmt(c.f(x))} – still ${fmt(Math.abs(x - near), 2)} away from the bottom at x = ${fmt(near, 2)}. ${Math.abs(res.path[at][0] - res.path[at - 1][0]) < 0.1 * Math.abs(x - near) ? `The last step moved only ${fmt(Math.abs(res.path[at][0] - res.path[at - 1][0]))}: with η = ${rate} the ball crawls, and a bigger learning rate would get there sooner.` : 'The ball is still moving: give it more steps, or adjust η.'}`,
    5,
    { steps: at, x: fmt(x), 'f(x)': fmt(c.f(x)), diverged: res.diverged },
  );
}

function runLine(v: FieldValues, rate: number, steps: number, momentum: boolean) {
  const pts = parseLinePoints(v['points']);
  const loss = mse(pts);
  const grad = mseGrad(pts);
  const res = descend([0, 0], loss, grad, rate, steps, momentum);
  const [bw, bb] = bestLine(pts);
  const best = loss([bw, bb]);
  let at = 0;
  const clip = (y: number) => Math.min(100, Math.max(0, y * 10));
  const t = new SceneTracer(() => {
    const [w, b] = res.path[at];
    const fine = Number.isFinite(w + b) && Math.abs(w) < LIMIT;
    const segments: PlaneSegment[] = [];
    if (fine) {
      segments.push({
        id: 'line',
        x1: 0,
        y1: clip(b),
        x2: 100,
        y2: clip(w * 10 + b),
        state: 'active',
      });
      pts.forEach((p, i) =>
        segments.push({
          id: `e${i}`,
          x1: p.x * 10,
          y1: p.y * 10,
          x2: p.x * 10,
          y2: clip(w * p.x + b),
          state: 'compare',
          dashed: true,
        }),
      );
    }
    return {
      chips: [
        { label: 'step', value: at },
        { label: 'w', value: fmt(w) },
        { label: 'b', value: fmt(b) },
        { label: 'MSE', value: fmt(res.loss[at]) },
      ],
      panels: [
        {
          kind: 'plane',
          label: 'points (0–10, drawn ×10), the line y = w·x + b and the errors',
          points: pts.map((p, i) => ({
            id: `p${i}`,
            x: p.x * 10,
            y: p.y * 10,
            state: 'visited' as const,
          })),
          segments,
        },
        lossBars('MSE after each step (last 30)', res.loss, at),
      ],
    };
  });
  t.snap(
    `Goal: fit a straight line y = w·x + b through ${plural(pts.length, 'point')} – the simplest "learning" there is. How bad a line is gets measured by the loss MSE, the average squared vertical error. Gradient descent starts with w = 0, b = 0 and nudges both numbers against their gradient (the slope of the loss) step by step${momentum ? `, with momentum β = ${BETA}` : ''}.`,
    -1,
    { points: pts.length, rate, steps },
  );
  t.snap(
    `Start: w = 0, b = 0 – a flat line along the bottom. Every point is far above it; MSE = ${fmt(res.loss[0])}.`,
    0,
    { w: 0, b: 0, MSE: fmt(res.loss[0]) },
  );
  for (at = 1; at < res.path.length; at++) {
    const [pw, pb] = res.path[at - 1];
    const [w, b] = res.path[at];
    const [gw, gb] = grad([pw, pb]);
    t.snap(
      `Step ${at}: loss ${fmt(res.loss[at - 1])} at w = ${fmt(pw)}, b = ${fmt(pb)}. Gradients ∂w = ${fmt(gw)}, ∂b = ${fmt(gb)} (${gw < 0 ? 'more slope would help' : 'less slope would help'}). ${momentum ? `With momentum: w = ${fmt(w)}, b = ${fmt(b)}` : `w = ${fmt(pw)} − ${rate}·${fmt(gw)} = ${fmt(w)}, b = ${fmt(pb)} − ${rate}·${fmt(gb)} = ${fmt(b)}`}. MSE = ${fmt(res.loss[at])}${res.loss[at] > res.loss[at - 1] ? ' – worse: the step was too big' : ''}.`,
      momentum ? 4 : 3,
      { step: at, w: fmt(w), b: fmt(b), MSE: fmt(res.loss[at]) },
    );
  }
  at = res.path.length - 1;
  const [w, b] = res.path[at];
  const gap = res.loss[at] - best;
  return t.finish(
    res.diverged
      ? `Diverged after ${plural(at, 'step')}: with η = ${rate} each step overshoots, and the loss grows instead of shrinking. Try a smaller learning rate.`
      : `After ${plural(at, 'step')}: y = ${fmt(w)}·x + ${fmt(b)}, MSE ${fmt(res.loss[at])}. The exact best line (least squares) is y = ${fmt(bw)}·x + ${fmt(bb)} with MSE ${fmt(best)}${gap < 1e-3 ? ' – reached.' : ` – ${fmt(gap)} to go. The loss surface is a long, narrow valley: the slope w settles fast, b crawls.${momentum ? ' With momentum a big η overshoots the valley floor: try a smaller one.' : ' More steps help, and so does momentum with a small η.'}`} Real networks learn exactly like this, only with millions of numbers instead of two.`,
    5,
    { steps: at, w: fmt(w), b: fmt(b), MSE: fmt(res.loss[at]), diverged: res.diverged },
  );
}

export const GRADIENT_DESCENT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'gradient-descent',
  legend: [
    { state: 'active', label: 'Ball / current line' },
    { state: 'visited', label: 'Earlier positions / data points' },
    { state: 'compare', label: 'Slope (tangent) / errors' },
    { state: 'found', label: 'True minimum' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Problem',
      kind: 'choice',
      default: 'curve',
      options: [
        { id: 'curve', label: 'Roll down a curve' },
        { id: 'line', label: 'Fit a line' },
      ],
    },
    {
      id: 'method',
      label: 'Update rule',
      kind: 'choice',
      default: 'plain',
      options: [
        { id: 'plain', label: 'Plain' },
        { id: 'momentum', label: 'Momentum' },
      ],
    },
    {
      id: 'curve',
      label: 'Curve',
      kind: 'select',
      default: 'bowl',
      options: CURVES.map((c) => ({ id: c.id, label: c.label })),
    },
    { id: 'rate', label: 'Learning rate η (e.g. 0.1)', kind: 'text', default: '0.1' },
    { id: 'start', label: 'Start x₀ (curve, −5 to 5)', kind: 'text', default: '-3' },
    { id: 'steps', label: 'Steps', kind: 'number', default: '30', min: 1, max: 150 },
    {
      id: 'points',
      label: 'Points x,y (line, 0–10)',
      kind: 'text',
      default: '0,1 1,3 2,4 3,6 4,7',
    },
  ],
  examples: [
    { label: 'Learning rate too small', values: { mode: 'curve', curve: 'bowl', rate: '0.01' } },
    {
      label: 'Too big: diverges',
      values: { mode: 'curve', curve: 'bowl', rate: '1.05', steps: '15' },
    },
    { label: 'Stuck in the higher valley', values: { mode: 'curve', curve: 'valley', start: '3' } },
    { label: 'Fit a line', values: { mode: 'line', steps: '60' } },
    {
      label: 'Line with momentum, small η',
      values: { mode: 'line', method: 'momentum', rate: '0.02', steps: '60' },
    },
  ],
  help: 'Roll down a curve: one number x is learnt. Fit a line: two numbers, w and b, are learnt from the points. The learning rate η is the step size; on the bowl, anything above 1 makes the ball fly off.',
  code: (v) => (v['mode'] === 'line' ? CODE_LINE : CODE_CURVE),
  random: (rand, v) => {
    const pts = Array.from({ length: randomInt(rand, 3, 8) }, (_, i) => {
      const x = i + randomInt(rand, 0, 1);
      return `${x},${Math.min(10, Math.max(0, Math.round(1 + x * 1.3 + randomInt(rand, -1, 1))))}`;
    });
    return {
      ...v,
      rate: ['0.02', '0.05', '0.1', '0.2', '0.4', '0.9'][randomInt(rand, 0, 5)],
      start: String(randomInt(rand, -40, 40) / 10),
      steps: String(randomInt(rand, 5, 60)),
      curve: CURVES[randomInt(rand, 0, CURVES.length - 1)].id,
      points: pts.join(' '),
    };
  },
  run: (v) => {
    const rate = parseDecimal(v['rate'], 'the learning rate', 0.0001, 5);
    if (rate <= 0) throw new InputError('The learning rate must be larger than 0.');
    const steps = parseOneInt(v['steps'], 'the number of steps', 1, 150);
    const momentum = v['method'] === 'momentum';
    return v['mode'] === 'line'
      ? runLine(v, rate, steps, momentum)
      : runCurve(v, rate, steps, momentum);
  },
};
