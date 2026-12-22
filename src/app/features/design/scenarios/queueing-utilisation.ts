import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { BarDatum } from '../../../ui/bar-chart/bar-chart';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { clusterPanel } from './cluster';

const CODE = [
  'customer i arrives at time a[i] (random gaps, λ per minute on average)',
  '  start ← max(a[i], end of the customer before)',
  '  wait[i] ← start − a[i]',
  '  end ← start + service time (random, μ per minute on average)',
  'theory: average wait ≈ ρ / (1 − ρ) × service time, with ρ = λ / μ',
  "Little's law: customers in the system L = λ × W",
];

/** Points of the textbook curve. */
const CURVE = [0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95];

const ALREADY = 'already in the system when the newest customer arrives';
const one = (x: number): string => x.toFixed(1);
const group = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export interface Customer {
  readonly arrive: number;
  readonly service: number;
  readonly start: number;
  readonly end: number;
  readonly wait: number;
}

/** A single-server queue with random (exponential) gaps and service times, in seconds. */
export function simulateQueue(lambda: number, mu: number, count: number, seed: number): Customer[] {
  const rand = seededRandom(seed);
  const exp = (perMinute: number) => (-Math.log(1 - rand()) * 60) / perMinute;
  const out: Customer[] = [];
  let clock = 0;
  let free = 0;
  for (let i = 0; i < count; i++) {
    clock += exp(lambda);
    const service = exp(mu);
    const start = Math.max(clock, free);
    free = start + service;
    out.push({ arrive: clock, service, start, end: free, wait: start - clock });
  }
  return out;
}

/** Customers in the long hidden run that checks the formula. */
export const LONG_RUN = 20_000;

/** Average wait in line over many customers (the same random stream as {@link simulateQueue}). */
export function averageWait(lambda: number, mu: number, count: number, seed: number): number {
  const rand = seededRandom(seed);
  const exp = (perMinute: number) => (-Math.log(1 - rand()) * 60) / perMinute;
  let clock = 0;
  let free = 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    clock += exp(lambda);
    const start = Math.max(clock, free);
    free = start + exp(mu);
    total += start - clock;
  }
  return total / count;
}

export const QUEUEING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'queueing-utilisation',
  legend: [
    { state: 'active', label: 'Current customer / your ρ' },
    { state: 'frontier', label: 'Waiting in line' },
    { state: 'found', label: 'Being served' },
    { state: 'removed', label: 'Waited longer than the theory average' },
  ],
  fields: [
    {
      id: 'arrival',
      label: 'Arrivals per minute (λ)',
      kind: 'number',
      default: '8',
      min: 1,
      max: 30,
    },
    {
      id: 'service',
      label: 'Served per minute (μ)',
      kind: 'number',
      default: '10',
      min: 1,
      max: 30,
    },
    { id: 'customers', label: 'Customers', kind: 'number', default: '30', min: 5, max: 40 },
    { id: 'seed', label: 'Random seed', kind: 'number', default: '9', min: 1, max: 999 },
  ],
  examples: [
    { label: 'Nearly full (ρ = 0.95)', values: { arrival: '19', service: '20' } },
    { label: 'Relaxed (ρ = 0.5)', values: { arrival: '5', service: '10' } },
  ],
  help: 'Gaps between arrivals and service times are random (but repeatable: the same seed gives the same run). A short run is noisy – try a few seeds and compare the average wait with the formula.',
  code: () => CODE,
  random: (rand, v) => {
    const mu = randomInt(rand, 6, 20);
    return {
      ...v,
      service: String(mu),
      arrival: String(Math.max(1, Math.round(mu * (0.5 + rand() * 0.45)))),
      seed: String(randomInt(rand, 1, 999)),
    };
  },
  run: (v) => {
    const lambda = parseOneInt(v['arrival'], 'the arrivals per minute', 1, 30);
    const mu = parseOneInt(v['service'], 'the customers served per minute', 1, 30);
    const n = parseOneInt(v['customers'], 'the number of customers', 5, 40);
    const seed = parseOneInt(v['seed'], 'the random seed', 1, 999);
    const rho = lambda / mu;
    const stable = rho < 1;
    const S = 60 / mu;
    const factor = stable ? rho / (1 - rho) : Infinity;
    const Wq = factor * S;
    const W = Wq + S;
    const perSecond = lambda / 60;
    const L = perSecond * W;
    const people = simulateQueue(lambda, mu, n, seed);

    let at = -1;
    let curve = false;
    const rhoText = rho.toFixed(2);
    const bars = (): BarDatum[] => {
      const points = CURVE.map((r) => ({ r, mine: false }));
      if (stable && !CURVE.some((r) => Math.abs(r - rho) < 1e-9))
        points.push({ r: rho, mine: true });
      return points
        .sort((a, b) => a.r - b.r)
        .map(({ r, mine }) => ({
          id: Math.round(r * 1000),
          value: Math.round((r / (1 - r)) * 10) / 10,
          caption: `ρ ${r.toFixed(2)}`,
          state: mine || Math.abs(r - rho) < 1e-9 ? 'active' : 'default',
        }));
    };
    const top = Math.max(19, stable ? factor : 0);

    const t = new SceneTracer(() => {
      const now = at >= 0 ? people[at].arrive : 0;
      const inLine = people.filter((p, j) => j < at && p.start > now);
      const serving = people.findIndex((p, j) => j < at && p.start <= now && p.end > now);
      const done = people.slice(0, Math.max(at + 1, 0));
      return {
        chips: [
          { label: 'ρ = λ / μ', value: `${lambda} / ${mu} = ${rhoText}` },
          { label: 'time', value: `${one(now)} s` },
          {
            label: 'average wait so far',
            value: done.length
              ? `${one(done.reduce((s, p) => s + p.wait, 0) / done.length)} s`
              : '–',
          },
          { label: 'theory', value: stable ? `${one(Wq)} s` : '∞' },
        ],
        panels: [
          clusterPanel(
            'arrivals → line → server',
            [
              { id: 'door', x: 0, y: 0, label: 'arrivals', width: 90, sub: `${lambda} per min` },
              {
                id: 'line',
                x: 190,
                y: 0,
                label: 'line',
                width: 76,
                sub: plural(inLine.length, 'waiting', 'waiting'),
                state: inLine.length ? 'frontier' : undefined,
              },
              {
                id: 'server',
                x: 380,
                y: 0,
                label: 'server',
                width: 84,
                sub: serving >= 0 ? `serving c${serving + 1}` : 'idle',
                state: serving >= 0 ? 'found' : undefined,
              },
            ],
            [
              { from: 'door', to: 'line', directed: true },
              { from: 'line', to: 'server', directed: true },
            ],
            at >= 0
              ? [{ id: `c${at + 1}`, from: 'door', to: 'line', label: `c${at + 1}`, at: 0.6 }]
              : [],
          ),
          serving < 0 && !inLine.length
            ? cellsPanel(ALREADY, ['–'], {}, [], ['nobody'])
            : cellsPanel(
                ALREADY,
                [
                  ...(serving >= 0 ? [`c${serving + 1}`] : []),
                  ...inLine.map((p) => `c${people.indexOf(p) + 1}`),
                ],
                Object.fromEntries(
                  [
                    ...(serving >= 0 ? ['found' as const] : []),
                    ...inLine.map(() => 'frontier' as const),
                  ].map((state, j) => [j, state]),
                ),
                [],
                [...(serving >= 0 ? ['served'] : []), ...inLine.map(() => 'waits')],
              ),
          {
            kind: 'bars',
            label: 'waiting time per customer (s)',
            height: 120,
            bars: done.map((p, j) => ({
              id: j,
              value: Math.round(p.wait),
              caption: `c${j + 1}`,
              state: j === at ? 'active' : stable && p.wait > Wq ? 'removed' : 'default',
            })),
          },
          ...(curve
            ? [
                {
                  kind: 'bars' as const,
                  label: 'theory: average wait in service times, ρ / (1 − ρ)',
                  height: 120,
                  max: top,
                  bars: bars(),
                },
              ]
            : []),
        ],
      };
    });

    t.snap(
      `Goal: see why the waiting time explodes as a server gets busy. Customers arrive at random, λ = ${lambda} per minute on average, and the server handles μ = ${mu} per minute (${one(S)} s each on average). So it is busy ρ = λ / μ = ${lambda} / ${mu} = ${rhoText} of the time – a utilisation of ${Math.round(rho * 100)} %.`,
      -1,
      { λ: `${lambda}/min`, μ: `${mu}/min`, ρ: rhoText, 'service time': `${one(S)} s` },
    );
    curve = true;
    t.snap(
      stable
        ? `Queueing theory (one server, random arrivals and service times) says the average wait in line is ρ / (1 − ρ) service times: 1 at ρ = 0.5, 4 at 0.8, 9 at 0.9 and 19 at 0.95. The last few per cent of utilisation cost the most. Here ρ / (1 − ρ) = ${rhoText} / ${(1 - rho).toFixed(2)} = ${one(factor)}, so the average wait is ${one(factor)} × ${one(S)} s = ${one(Wq)} s.`
        : `Queueing theory says the average wait in line is ρ / (1 − ρ) service times: 1 at ρ = 0.5, 4 at 0.8, 19 at 0.95. Here ρ = ${rhoText} ≥ 1: more customers arrive than the server can ever handle, so the line grows without limit and there is no finite average.`,
      4,
      stable
        ? { 'ρ / (1 − ρ)': one(factor), 'expected wait': `${one(Wq)} s` }
        : { ρ: rhoText, 'expected wait': '∞' },
    );

    people.forEach((p, i) => {
      at = i;
      const ahead = people.filter((q, j) => j < i && q.end > p.arrive).length;
      t.snap(
        p.wait === 0
          ? `Customer c${i + 1} arrives at ${one(p.arrive)} s and the server is free, so service starts at once: no wait. It takes ${one(p.service)} s.`
          : `Customer c${i + 1} arrives at ${one(p.arrive)} s and finds ${plural(ahead, 'customer')} in the system. The server is busy until ${one(p.start)} s, so c${i + 1} waits ${one(p.start)} − ${one(p.arrive)} = ${one(p.wait)} s${stable && p.wait > Wq ? ` – longer than the ${one(Wq)} s average from the formula` : ''}. Service then takes ${one(p.service)} s.`,
        p.wait === 0 ? 1 : 2,
        {
          customer: `c${i + 1}`,
          arrives: `${one(p.arrive)} s`,
          start: `${one(p.start)} s`,
          wait: `${one(p.wait)} s`,
          ahead,
        },
      );
    });

    at = n - 1;
    const avg = people.reduce((s, p) => s + p.wait, 0) / n;
    const worst = Math.max(...people.map((p) => p.wait));
    const long = averageWait(lambda, mu, LONG_RUN, seed);
    return t.finish(
      stable
        ? `${n} customers served: their average wait in line was ${one(avg)} s, the longest ${one(worst)} s. A short run that starts with an empty line is noisy, and at high ρ the line needs hundreds of customers to build up. Over ${group(LONG_RUN)} customers (same seed) the average is ${one(long)} s, against ${one(Wq)} s from the formula. Little's law links the averages: L = λ × W = ${perSecond.toFixed(3)} per s × ${one(W)} s (wait ${one(Wq)} + service ${one(S)}) = ${one(L)} customers in the system. At ρ = 0.95 the same server would make people wait 19 service times – keep busy servers below about 70–80 %.`
        : `${n} customers served. With ρ = ${rhoText} ≥ 1 the waits only grow: the average was ${one(avg)} s and the last customer waited ${one(people[n - 1].wait)} s. Over ${group(LONG_RUN)} customers the average would be ${group(Math.round(long))} s and still rising – the only cure is more capacity or less load.`,
      stable ? 5 : 4,
      stable
        ? {
            'average wait (sim)': `${one(avg)} s`,
            'average wait (formula)': `${one(Wq)} s`,
            'average wait (long run)': `${one(long)} s`,
            L: `${perSecond.toFixed(3)} × ${one(W)} = ${one(L)}`,
          }
        : { 'average wait (sim)': `${one(avg)} s`, ρ: rhoText },
    );
  },
};
