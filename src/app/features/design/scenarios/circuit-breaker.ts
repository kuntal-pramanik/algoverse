import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { ScenePanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel } from './cluster';

/** A healthy answer takes this long (ms). */
const OK_MS = 100;
/** A call to a broken service hangs until this timeout (ms). */
const TIMEOUT_MS = 2000;

type BreakerState = 'closed' | 'open' | 'half';
type Result = 'ok' | 'fail' | 'fast';

const CODE_BREAKER = [
  'call() once per second:',
  '  open and the cool-down is not over: fail fast – do not call',
  '  open and the cool-down is over: half open – let one trial call through',
  '  call the service (wait for the answer or the timeout)',
  '  success: closed; failures ← 0; cool-down ← base',
  '  failure: failures + 1; at K failures (or a failed trial): open',
  '  a failed trial doubles the cool-down, up to the cap',
];
const CODE_NONE = [
  'call() once per second:',
  '  call the service and wait for the answer or the timeout',
  '  failure: the caller has waited the whole timeout for nothing',
];

const STATE_NAME: Record<BreakerState, string> = {
  closed: 'closed',
  open: 'open',
  half: 'half open',
};

export interface BreakerStep {
  readonly up: boolean;
  readonly state: BreakerState;
  readonly result: Result;
}

/** Reads the health of the service, one letter per second: u = up, d = down. */
export function parseHealth(text: string | undefined): boolean[] {
  const t = (text ?? '').replace(/[\s,]+/g, '').toLowerCase();
  if (!t) throw new InputError('Type the health of the service first, e.g. uuuddddduuu.');
  const bad = [...t].find((c) => c !== 'u' && c !== 'd');
  if (bad)
    throw new InputError(`"${bad}" cannot be used: write u (up) or d (down) for each second.`);
  if (t.length < 4) throw new InputError('Give at least 4 seconds of health.');
  if (t.length > 40)
    throw new InputError('Please use at most 40 seconds so the animation stays readable.');
  return [...t].map((c) => c === 'u');
}

export const CIRCUIT_BREAKER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'circuit-breaker',
  legend: [
    { state: 'active', label: 'Current state / call' },
    { state: 'found', label: 'Successful call / service up' },
    { state: 'removed', label: 'Failed call (waited for the timeout) / service down' },
    { state: 'compare', label: 'Failed fast (not called)' },
    { state: 'frontier', label: 'Trial call (half open)' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Caller',
      kind: 'choice',
      default: 'breaker',
      options: [
        { id: 'breaker', label: 'With circuit breaker' },
        { id: 'none', label: 'No breaker' },
      ],
    },
    {
      id: 'health',
      label: 'Service health per second (u = up, d = down)',
      kind: 'text',
      default: 'uuuddddddddddddduuuuuuu',
    },
    { id: 'failures', label: 'Failures to open (K)', kind: 'number', default: '3', min: 1, max: 5 },
    { id: 'cooldown', label: 'Cool-down (seconds)', kind: 'number', default: '2', min: 1, max: 10 },
    { id: 'cap', label: 'Longest cool-down (cap)', kind: 'number', default: '8', min: 1, max: 30 },
  ],
  examples: [
    {
      label: 'A short hiccup',
      values: { mode: 'breaker', health: 'uuuuduuuuduuuu', failures: '2' },
    },
    {
      label: 'Fixed cool-down',
      values: { mode: 'breaker', cooldown: '3', cap: '3' },
    },
  ],
  help: `The caller makes one call per second. A healthy answer takes ${OK_MS} ms; a call to a broken service hangs for the ${TIMEOUT_MS / 1000} s timeout. Each failed trial doubles the cool-down (2, 4, 8 …) up to the cap – exponential backoff.`,
  code: (v) => (v['mode'] === 'none' ? CODE_NONE : CODE_BREAKER),
  random: (rand, v) => {
    const parts: string[] = [];
    let len = 0;
    while (len < 18) {
      const up = randomInt(rand, 2, 5);
      const down = randomInt(rand, 1, 9);
      parts.push('u'.repeat(up), 'd'.repeat(down));
      len += up + down;
    }
    parts.push('u'.repeat(randomInt(rand, 3, 6)));
    const cooldown = randomInt(rand, 1, 3);
    return {
      ...v,
      health: parts.join('').slice(0, 40),
      failures: String(randomInt(rand, 1, 4)),
      cooldown: String(cooldown),
      cap: String(cooldown * [1, 2, 4][randomInt(rand, 0, 2)]),
    };
  },
  run: (v) => {
    const breaker = v['mode'] !== 'none';
    const health = parseHealth(v['health']);
    const K = parseOneInt(v['failures'], 'the failures to open', 1, 5);
    const base = parseOneInt(v['cooldown'], 'the cool-down', 1, 10);
    const cap = parseOneInt(v['cap'], 'the longest cool-down', 1, 30);
    if (cap < base)
      throw new InputError(
        `The longest cool-down (${cap} s) must not be shorter than the cool-down (${base} s).`,
      );

    let state: BreakerState = 'closed';
    let failures = 0;
    let cool = base;
    let reopenAt = -1;
    let now = -1;
    let edge = '';
    let flying: Message[] = [];
    const results: (Result | undefined)[] = health.map(() => undefined);
    const toService = () => results.filter((r) => r === 'ok' || r === 'fail').length;
    const toBroken = () => results.filter((r) => r === 'fail').length;
    const fast = () => results.filter((r) => r === 'fast').length;
    const waited = () =>
      results.reduce((s, r) => s + (r === 'ok' ? OK_MS : r === 'fail' ? TIMEOUT_MS : 0), 0);

    const diagram = (): ScenePanel =>
      clusterPanel(
        'breaker states',
        [
          { id: 'closed', x: 0, y: 0, label: 'closed', width: 84, round: false },
          { id: 'open', x: 300, y: 0, label: 'open', width: 84 },
          { id: 'half', x: 150, y: 150, label: 'half open', width: 100 },
        ].map((b) => ({
          ...b,
          state: b.id === state ? ('active' as const) : undefined,
          sub:
            b.id === 'closed'
              ? `failures ${failures} / ${K}`
              : b.id === 'open'
                ? `cool-down ${cool} s`
                : 'one trial',
        })),
        [
          { from: 'closed', to: 'open', label: `${K} failures`, directed: true },
          { from: 'open', to: 'half', label: 'cool-down over', directed: true, curve: 18 },
          { from: 'half', to: 'open', label: 'trial fails', directed: true, curve: 18 },
          { from: 'half', to: 'closed', label: 'trial ok', directed: true },
        ].map((l) => ({
          ...l,
          state: edge === `${l.from}>${l.to}` ? ('active' as const) : undefined,
        })),
      );

    const t = new SceneTracer(() => {
      const r = now >= 0 ? results[now] : undefined;
      const up = now >= 0 ? health[now] : true;
      return {
        chips: [
          { label: 'time', value: `${Math.max(now, 0)} s` },
          ...(breaker ? [{ label: 'state', value: STATE_NAME[state] }] : []),
          { label: 'calls to the service', value: toService() },
          { label: 'calls to it while down', value: toBroken() },
          { label: 'failed fast', value: fast() },
        ],
        panels: [
          clusterPanel(
            breaker ? 'caller → breaker → service' : 'caller → service',
            [
              { id: 'caller', x: 0, y: 0, label: 'caller', width: 76 },
              ...(breaker
                ? [
                    {
                      id: 'breaker',
                      x: 180,
                      y: 0,
                      label: 'breaker',
                      width: 84,
                      sub: STATE_NAME[state],
                      state: state === 'open' ? ('compare' as const) : undefined,
                    },
                  ]
                : []),
              {
                id: 'service',
                x: 360,
                y: 0,
                label: 'service',
                width: 84,
                sub: up ? 'up' : 'down',
                state: up ? ('found' as const) : ('removed' as const),
              },
            ],
            breaker
              ? [
                  { from: 'caller', to: 'breaker', directed: true },
                  {
                    from: 'breaker',
                    to: 'service',
                    directed: true,
                    dashed: state === 'open',
                    state: r === 'fast' ? ('muted' as const) : undefined,
                  },
                ]
              : [{ from: 'caller', to: 'service', directed: true }],
            flying,
          ),
          ...(breaker ? [diagram()] : []),
          cellsPanel(
            'service health per second',
            health.map((u) => (u ? 'up' : 'down')),
            Object.fromEntries(health.map((u, i) => [i, u ? 'found' : 'removed'] as const)),
            now >= 0 ? [{ index: now, label: 'now', tone: 'active' }] : [],
          ),
          cellsPanel(
            'calls (✓ answered, ✗ timed out, – failed fast)',
            results.map((x) => (x === 'ok' ? '✓' : x === 'fail' ? '✗' : x === 'fast' ? '–' : '')),
            Object.fromEntries(
              results.map((x, i): [number, VisualState | undefined] => [
                i,
                x === 'ok'
                  ? 'found'
                  : x === 'fail'
                    ? 'removed'
                    : x === 'fast'
                      ? 'compare'
                      : 'muted',
              ]),
            ),
            now >= 0 ? [{ index: now, label: 'now', tone: 'active' }] : [],
          ),
        ],
      };
    });

    t.snap(
      breaker
        ? `Goal: stop calling a service that is broken, so callers get a quick "no" instead of hanging, and the sick service gets room to recover. A circuit breaker sits in front of it. Closed: calls go through. After ${K} failures in a row it opens: calls fail fast for a cool-down of ${base} s. Then it is half open: one trial call decides – success closes it, failure opens it again with a doubled cool-down (at most ${cap} s).`
        : `Goal: see what happens without a circuit breaker. The caller simply calls the service every second. A healthy answer takes ${OK_MS} ms, but while the service is down every call hangs for the full ${TIMEOUT_MS / 1000} s timeout – and keeps hammering the sick service.`,
      -1,
      breaker
        ? { K, 'cool-down': `${base} s`, cap: `${cap} s`, seconds: health.length }
        : { seconds: health.length, timeout: `${TIMEOUT_MS} ms` },
    );

    const hit = (to: string, label: string, s: VisualState): Message[] => [
      { id: `c${now}`, from: breaker ? 'breaker' : 'caller', to, label, state: s, at: 0.6 },
    ];

    health.forEach((up, i) => {
      now = i;
      edge = '';
      const tag = `${i} s:`;
      if (!breaker) {
        results[i] = up ? 'ok' : 'fail';
        flying = hit('service', up ? '✓' : '✗', up ? 'found' : 'removed');
        t.snap(
          up
            ? `${tag} the service is up and answers in ${OK_MS} ms.`
            : `${tag} the service is down. The caller waits the full ${TIMEOUT_MS / 1000} s timeout and gets an error – that is ${plural(toBroken(), 'call')} to the broken service so far.`,
          up ? 1 : 2,
          { second: i, service: up ? 'up' : 'down', 'waited (ms)': waited() },
        );
        return;
      }
      if (state === 'open' && i < reopenAt) {
        results[i] = 'fast';
        flying = [
          { id: `c${i}`, from: 'breaker', to: 'caller', label: '–', state: 'compare', at: 0.5 },
        ];
        t.snap(
          `${tag} the breaker is open until ${reopenAt} s, so it fails the call at once without touching the service (${reopenAt - i} s of cool-down left). The caller gets a quick error${up ? ' – even though the service is in fact up again; the breaker cannot know without trying' : ' and the broken service gets no extra load'}.`,
          1,
          { second: i, state: 'open', 'open until': `${reopenAt} s` },
        );
        return;
      }
      if (state === 'open') {
        state = 'half';
        edge = 'open>half';
        flying = hit('service', 'trial', 'frontier');
        results[i] = up ? 'ok' : 'fail';
        t.snap(
          `${tag} the cool-down is over (${reopenAt} s reached), so the breaker turns half open and lets this one call through as a trial. The service is ${up ? 'up' : 'down'}.`,
          2,
          { second: i, state: 'half open' },
        );
        if (up) {
          state = 'closed';
          failures = 0;
          cool = base;
          edge = 'half>closed';
          flying = [];
          t.snap(
            `The trial succeeds, so the breaker closes: calls flow normally again, the failure count is 0 and the cool-down is back to ${base} s.`,
            4,
            { second: i, state: 'closed', 'cool-down': `${base} s` },
          );
        } else {
          const before = cool;
          cool = Math.min(cap, cool * 2);
          reopenAt = i + cool;
          state = 'open';
          edge = 'half>open';
          flying = [];
          t.snap(
            `The trial times out, so the breaker opens again. Cool-down: min(${cap}, ${before} × 2) = ${cool} s, so it waits until ${reopenAt} s${cool > before ? ' – longer than last time. Backing off exponentially stops a struggling service from being poked too often.' : `: the cap of ${cap} s stops it from growing further.`}`,
            6,
            { second: i, state: 'open', 'cool-down': `min(${cap}, ${before} × 2) = ${cool} s` },
          );
        }
        return;
      }
      results[i] = up ? 'ok' : 'fail';
      if (up) {
        const had = failures;
        failures = 0;
        flying = hit('service', '✓', 'found');
        t.snap(
          `${tag} the breaker is closed and the call goes through. The service answers in ${OK_MS} ms${had ? `, so the failure count drops from ${had} back to 0` : ''}.`,
          4,
          { second: i, state: 'closed', failures: 0 },
        );
        return;
      }
      failures++;
      flying = hit('service', '✗', 'removed');
      if (failures < K) {
        t.snap(
          `${tag} the call goes through, but the service is down: the caller waits ${TIMEOUT_MS / 1000} s for nothing. Failures in a row: ${failures} of ${K}, so the breaker stays closed.`,
          5,
          { second: i, state: 'closed', failures: `${failures} / ${K}` },
        );
        return;
      }
      state = 'open';
      reopenAt = i + cool;
      edge = 'closed>open';
      t.snap(
        `${tag} another timeout – that makes ${failures} failures in a row, the limit K = ${K}. The breaker opens: for the next ${plural(cool, 'second')} (until ${i} + ${cool} = ${reopenAt} s) every call fails fast.`,
        5,
        { second: i, state: 'open', failures: `${failures} / ${K}`, 'open until': `${reopenAt} s` },
      );
    });

    now = health.length - 1;
    edge = '';
    flying = [];
    const broken = health.filter((u) => !u).length;
    const upButFast = results.filter((r, i) => r === 'fast' && health[i]).length;
    return t.finish(
      breaker
        ? `Over ${plural(health.length, 'second')} the service was down for ${broken}. With the breaker only ${plural(toBroken(), 'call')} reached it while it was down; ${fast() ? `${plural(fast(), 'call')} failed fast instead of hanging ${TIMEOUT_MS / 1000} s each` : `the breaker never opened, because there were never ${K} failures in a row`}. Callers waited ${(waited() / 1000).toFixed(1)} s in total, against ${((broken * TIMEOUT_MS + (health.length - broken) * OK_MS) / 1000).toFixed(1)} s without a breaker.${upButFast ? ` The price: ${plural(upButFast, 'call')} failed fast although the service was already up again – the breaker only learns that from a trial call.` : ''}`
        : !broken
          ? `The service never went down, so all ${health.length} calls were answered in ${OK_MS} ms each – a breaker only matters when something fails.`
          : `Without a breaker all ${plural(broken, 'call')} during the outage hit the broken service, and each one made the caller wait ${TIMEOUT_MS / 1000} s: ${(waited() / 1000).toFixed(1)} s of waiting in total. A circuit breaker would fail most of them in no time and give the service a rest.`,
      -1,
      {
        'calls to the service': toService(),
        'calls while down': toBroken(),
        'failed fast': fast(),
        'waited (s)': (waited() / 1000).toFixed(1),
      },
    );
  },
};
