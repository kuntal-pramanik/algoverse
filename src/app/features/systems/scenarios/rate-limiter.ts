import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { ScenePanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';

const CODE: Record<string, readonly string[]> = {
  bucket: [
    'tokens ← L; last ← 0',
    'request at time t:',
    '  tokens ← min(L, tokens + (t − last) · L / W)   ▸ refill',
    '  if tokens ≥ 1: tokens ← tokens − 1; allow',
    '  else: reject',
  ],
  fixed: [
    'count ← 0; window ← 0',
    'request at time t:',
    '  if ⌊t / W⌋ ≠ window: window ← ⌊t / W⌋; count ← 0',
    '  if count < L: count ← count + 1; allow',
    '  else: reject',
  ],
  sliding: [
    'log ← empty',
    'request at time t:',
    '  drop every entry ≤ t − W from the log',
    '  if |log| < L: log.push(t); allow',
    '  else: reject',
  ],
};
const INTRO: Record<string, string> = {
  bucket:
    'A bucket holds up to L tokens and refills at a steady rate. Each request costs one token, so short bursts are fine while the long-term rate stays limited.',
  fixed:
    'Count requests per clock window and start again at 0 in the next one. Simple and cheap – but two bursts on both sides of a border slip through.',
  sliding:
    'Remember the time of every allowed request and count those of the last W seconds. Exact at any moment, but it needs memory for each request.',
};

export const RATE_LIMITER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'rate-limiter',
  legend: [
    { state: 'active', label: 'Current request' },
    { state: 'found', label: 'Allowed' },
    { state: 'removed', label: 'Rejected' },
    { state: 'frontier', label: 'Token / entry that counts' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Strategy',
      kind: 'choice',
      default: 'bucket',
      options: [
        { id: 'bucket', label: 'Token bucket' },
        { id: 'fixed', label: 'Fixed window' },
        { id: 'sliding', label: 'Sliding window' },
      ],
    },
    {
      id: 'times',
      label: 'Request times (seconds)',
      kind: 'text',
      default: '1, 7, 8, 8, 9, 10, 10, 11, 14, 20',
    },
    { id: 'limit', label: 'Limit L', kind: 'number', default: '3', min: 1, max: 8 },
    { id: 'window', label: 'Window W (seconds)', kind: 'number', default: '10', min: 1, max: 60 },
  ],
  examples: [
    {
      label: 'Burst at the border',
      values: { mode: 'fixed', times: '8, 9, 9, 10, 11, 11', limit: '3', window: '10' },
    },
  ],
  help: 'Run the same request times with all three strategies and compare what gets through.',
  code: (v) => CODE[v['mode']] ?? CODE['bucket'],
  random: (rand) => {
    let t = 0;
    return {
      times: Array.from({ length: randomInt(rand, 8, 12) }, () => {
        t += [0, 0, 1, 1, 2, 5][randomInt(rand, 0, 5)];
        return t;
      }).join(', '),
    };
  },
  run: (v) => {
    const mode = CODE[v['mode']] ? v['mode'] : 'bucket';
    const times = parseInts(v['times'], { what: 'request times', maxCount: 16, lo: 0, hi: 999 });
    if (times.some((x, i) => i > 0 && x < times[i - 1]))
      throw new InputError('Request times must not go backwards.');
    const L = parseOneInt(v['limit'], 'the limit', 1, 8);
    const W = parseOneInt(v['window'], 'the window', 1, 60);
    const verdict: boolean[] = [];
    let at = -1;
    let tokens = L;
    let last = 0;
    let window = 0;
    let count = 0;
    let log: number[] = [];
    const round = (x: number) => Math.round(x * 100) / 100;
    const allowed = () => verdict.filter(Boolean).length;
    const slots = (label: string, filled: number, value: string): ScenePanel =>
      cellsPanel(
        label,
        Array.from({ length: L }, (_, i) => (i < filled ? value : '')),
        Object.fromEntries(
          Array.from({ length: L }, (_, i) => [i, i < filled ? ('frontier' as const) : undefined]),
        ),
      );
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'allowed', value: allowed() },
        { label: 'rejected', value: verdict.length - allowed() },
        ...(mode === 'bucket' ? [{ label: 'tokens', value: round(tokens) }] : []),
        ...(mode === 'fixed'
          ? [{ label: 'window', value: `${window * W}–${(window + 1) * W - 1} s` }]
          : []),
      ],
      panels: [
        cellsPanel(
          'requests (arrival time in seconds)',
          times,
          Object.fromEntries(
            times.map((_, i): [number, VisualState | undefined] => [
              i,
              verdict[i] === undefined
                ? i === at
                  ? 'active'
                  : undefined
                : verdict[i]
                  ? 'found'
                  : 'removed',
            ]),
          ),
          at >= 0 ? [{ index: at, label: 'now', tone: 'active' }] : [],
          times.map((_, i) => (verdict[i] === undefined ? '' : verdict[i] ? 'ok' : 'no')),
        ),
        mode === 'bucket'
          ? slots('bucket (whole tokens)', Math.floor(tokens + 1e-9), '●')
          : mode === 'fixed'
            ? slots('requests counted in this window', count, '✓')
            : cellsPanel(
                `log – allowed requests of the last ${W} s`,
                log,
                Object.fromEntries(log.map((_, i) => [i, 'frontier' as const])),
              ),
      ],
    }));
    t.snap(
      `Goal: let at most about ${plural(L, 'request')} through per ${plural(W, 'second')} and turn the rest away. ${INTRO[mode]}`,
      0,
      { L, W },
    );
    times.forEach((time, i) => {
      at = i;
      let ok: boolean;
      let why: string;
      if (mode === 'bucket') {
        const gain = ((time - last) * L) / W;
        const before = tokens;
        tokens = Math.min(L, tokens + gain);
        t.snap(
          `Request at ${time} s. Since the last one ${plural(time - last, 'second')} passed: refill ${time - last} · ${L}/${W} = ${round(gain)}, so tokens = min(${L}, ${round(before)} + ${round(gain)}) = ${round(tokens)}.`,
          2,
          { t: time, tokens: round(tokens) },
        );
        last = time;
        ok = tokens >= 1 - 1e-9;
        why = ok
          ? `At least one token is there: take it. ${round(tokens - 1)} left.`
          : `Only ${round(tokens)} tokens – not a whole one.`;
        if (ok) tokens = Math.max(0, tokens - 1);
      } else if (mode === 'fixed') {
        const w = Math.floor(time / W);
        if (w !== window) {
          window = w;
          count = 0;
          t.snap(
            `${time} s lies in a new window (${w * W}–${(w + 1) * W - 1} s): the counter restarts at 0.`,
            2,
            {
              t: time,
              window: w,
            },
          );
        }
        ok = count < L;
        why = ok
          ? `${count} of ${L} used in this window, so there is room.`
          : `All ${L} of this window are used up.`;
        if (ok) count++;
      } else {
        const old = log.length;
        log = log.filter((x) => x > time - W);
        if (log.length < old)
          t.snap(
            `Request at ${time} s: ${plural(old - log.length, 'entry is', 'entries are')} ${W} s old or older and drop out of the log.`,
            2,
            { t: time, log: log.length },
          );
        ok = log.length < L;
        why = ok
          ? `${log.length} of ${L} used in the last ${W} s, so there is room.`
          : `Already ${L} requests in the last ${W} s.`;
        if (ok) log = [...log, time];
      }
      verdict[i] = ok;
      t.snap(`Request at ${time} s: ${why} ${ok ? 'Allowed.' : 'Rejected.'}`, ok ? 3 : 4, {
        t: time,
        allowed: ok,
      });
    });
    at = -1;
    let peak = 0;
    const passed = times.filter((_, i) => verdict[i]);
    for (const end of passed)
      peak = Math.max(peak, passed.filter((x) => x > end - W && x <= end).length);
    return t.finish(
      `${allowed()} of ${times.length} requests got through. The busiest ${plural(W, 'second')} saw ${plural(peak, 'allowed request')}${peak > L ? ` – more than the limit ${L}! ${mode === 'fixed' ? 'That is the border weakness of fixed windows.' : 'A full bucket plus the refill allows such a burst.'}` : `, within the limit ${L}`}.`,
      1,
      { allowed: allowed(), peak, verdict: verdict.map((x) => (x ? '1' : '0')).join('') },
    );
  },
};
