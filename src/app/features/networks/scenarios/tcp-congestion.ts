import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarsPanel, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { parseNumberSet } from './lists';

const code = (variant: Variant): readonly string[] => [
  'cwnd = 1 segment, ssthresh = its starting value',
  'every round trip: send cwnd segments',
  'slow start (cwnd < ssthresh): cwnd = 2 · cwnd, but not past ssthresh',
  'congestion avoidance (cwnd ≥ ssthresh): cwnd = cwnd + 1',
  'timeout: ssthresh = ⌊cwnd / 2⌋ (at least 2), cwnd = 1 → slow start again',
  variant === 'reno'
    ? '3 duplicate ACKs: ssthresh = ⌊cwnd / 2⌋, cwnd = ssthresh (fast recovery)'
    : '3 duplicate ACKs: ssthresh = ⌊cwnd / 2⌋, cwnd = 1 (Tahoe treats it like a timeout)',
];

type Variant = 'tahoe' | 'reno';
type Loss = 'dup' | 'timeout';

export interface CongestionRound {
  readonly round: number;
  readonly cwnd: number;
  readonly ssthresh: number;
  readonly loss?: Loss;
}

interface Setup {
  readonly variant: Variant;
  readonly ssthresh: number;
  readonly rounds: number;
  readonly losses: ReadonlyMap<number, Loss>;
}

function setupOf(v: FieldValues): Setup {
  const rounds = parseOneInt(v['rounds'], 'the number of round trips', 5, 40);
  const ssthresh = parseOneInt(v['ssthresh'], 'the starting ssthresh', 2, 64);
  const dup = parseNumberSet(v['dup'], 'rounds with 3 duplicate ACKs', rounds);
  const timeouts = parseNumberSet(v['timeouts'], 'rounds with a timeout', rounds);
  const both = dup.find((r) => timeouts.includes(r));
  if (both !== undefined)
    throw new InputError(
      `Round ${both} is listed both as a timeout and as 3 duplicate ACKs; pick one.`,
    );
  const losses = new Map<number, Loss>();
  for (const r of dup) losses.set(r, 'dup');
  for (const r of timeouts) losses.set(r, 'timeout');
  return { variant: v['variant'] === 'tahoe' ? 'tahoe' : 'reno', ssthresh, rounds, losses };
}

/** cwnd and ssthresh at the start of every round trip. */
export function congestion(
  variant: Variant,
  ssthresh0: number,
  rounds: number,
  losses: ReadonlyMap<number, Loss>,
): CongestionRound[] {
  const out: CongestionRound[] = [];
  let cwnd = 1;
  let ssthresh = ssthresh0;
  for (let r = 1; r <= rounds; r++) {
    const loss = losses.get(r);
    out.push({ round: r, cwnd, ssthresh, loss });
    if (loss) {
      ssthresh = Math.max(2, Math.floor(cwnd / 2));
      cwnd = loss === 'dup' && variant === 'reno' ? ssthresh : 1;
    } else if (cwnd < ssthresh) cwnd = Math.min(2 * cwnd, ssthresh);
    else cwnd += 1;
  }
  return out;
}

export const TCP_CONGESTION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tcp-congestion',
  legend: [
    { state: 'active', label: 'Slow start (doubling)' },
    { state: 'sorted', label: 'Congestion avoidance (+1)' },
    { state: 'removed', label: 'A segment was lost this round' },
    { state: 'compare', label: 'Current round' },
  ],
  fields: [
    {
      id: 'variant',
      label: 'TCP version',
      kind: 'choice',
      default: 'reno',
      options: [
        { id: 'reno', label: 'Reno (fast recovery)' },
        { id: 'tahoe', label: 'Tahoe' },
      ],
    },
    {
      id: 'ssthresh',
      label: 'Starting ssthresh (segments)',
      kind: 'number',
      default: '16',
      min: 2,
      max: 64,
    },
    { id: 'rounds', label: 'Round trips', kind: 'number', default: '26', min: 5, max: 40 },
    {
      id: 'dup',
      label: 'Rounds with 3 duplicate ACKs',
      kind: 'text',
      default: '11 20',
      placeholder: 'e.g. 11 20 or none',
    },
    {
      id: 'timeouts',
      label: 'Rounds with a timeout',
      kind: 'text',
      default: '15',
      placeholder: 'e.g. 15 or none',
    },
  ],
  examples: [
    { label: 'Tahoe on the same losses', values: { variant: 'tahoe' } },
    { label: 'No losses at all', values: { dup: 'none', timeouts: 'none', rounds: '16' } },
    {
      label: 'Only duplicate ACKs: the saw tooth',
      values: { dup: '9 15 21 27', timeouts: 'none', rounds: '32', ssthresh: '8' },
    },
  ],
  help: 'One bar per round trip: how many segments TCP dared to send (cwnd). A timeout means nothing came back at all; 3 duplicate ACKs mean only one segment went missing while later ones still arrived.',
  code: (v) => code(v['variant'] === 'tahoe' ? 'tahoe' : 'reno'),
  random: (rand, v) => {
    const rounds = randomInt(rand, 12, 36);
    const picks = new Set<number>();
    for (let i = randomInt(rand, 0, 4); i > 0; i--) picks.add(randomInt(rand, 3, rounds));
    const list = [...picks];
    const cut = randomInt(rand, 0, list.length);
    const show = (xs: number[]) => (xs.length ? xs.join(' ') : 'none');
    return {
      ...v,
      variant: rand() < 0.5 ? 'reno' : 'tahoe',
      ssthresh: String(randomInt(rand, 4, 32)),
      rounds: String(rounds),
      dup: show(list.slice(0, cut)),
      timeouts: show(list.slice(cut)),
    };
  },
  run: (v) => {
    const s = setupOf(v);
    const rows = congestion(s.variant, s.ssthresh, s.rounds, s.losses);
    const top = Math.max(...rows.map((r) => r.cwnd), s.ssthresh);
    let shown = 0;
    let sent = 0;
    const phase = (r: CongestionRound): VisualState =>
      r.loss ? 'removed' : r.cwnd < r.ssthresh ? 'active' : 'sorted';

    const t = new SceneTracer(() => {
      const bars: BarsPanel = {
        kind: 'bars',
        label: 'cwnd per round trip (segments sent)',
        bars: rows.slice(0, shown).map((r, i) => ({
          id: r.round,
          value: r.cwnd,
          state: i === shown - 1 && !r.loss ? 'compare' : phase(r),
          caption: String(r.round),
        })),
        max: top,
      };
      const cur = rows[Math.max(0, shown - 1)];
      return {
        chips: [
          { label: 'round', value: shown || '–' },
          { label: 'cwnd', value: shown ? cur.cwnd : 1 },
          { label: 'ssthresh', value: shown ? cur.ssthresh : s.ssthresh },
          { label: 'segments sent', value: sent },
        ],
        panels: [
          bars.bars.length ? bars : { ...bars, bars: [{ id: 0, value: 0, caption: '–' }] },
          cellsPanel(
            'ssthresh at each round',
            shown ? rows.slice(0, shown).map((r) => r.ssthresh) : ['–'],
            shown ? { [shown - 1]: 'compare' } : {},
            [],
            shown ? rows.slice(0, shown).map((r) => String(r.round)) : [''],
          ),
        ],
      };
    });

    t.snap(
      `Goal: find out how fast this connection may send without flooding the routers between the two computers. Nobody tells TCP the free capacity, so it probes: the congestion window cwnd (segments in flight per round trip) grows quickly from 1 up to ssthresh = ${s.ssthresh} (slow start), then by one per round trip (congestion avoidance). A lost segment is the signal of a full queue: TCP cuts its speed and starts probing again.`,
      0,
      { cwnd: 1, ssthresh: s.ssthresh, variant: s.variant },
    );
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      shown = i + 1;
      sent += r.cwnd;
      const nxt = rows[i + 1];
      const after = nxt
        ? { cwnd: nxt.cwnd, ssthresh: nxt.ssthresh }
        : (() => {
            const last = congestion(s.variant, s.ssthresh, s.rounds + 1, s.losses).at(-1)!;
            return { cwnd: last.cwnd, ssthresh: last.ssthresh };
          })();
      if (r.loss === 'timeout') {
        t.snap(
          `Round ${r.round}: TCP sends ${plural(r.cwnd, 'segment')}, but no ACK returns before the timer runs out – a timeout, the worst sign. ssthresh = max(2, ⌊${r.cwnd} / 2⌋) = ${after.ssthresh} and cwnd falls back to 1: slow start from the beginning.`,
          4,
          { round: r.round, cwnd: r.cwnd, 'new ssthresh': after.ssthresh, 'new cwnd': after.cwnd },
        );
      } else if (r.loss === 'dup') {
        t.snap(
          s.variant === 'reno'
            ? `Round ${r.round}: TCP sends ${plural(r.cwnd, 'segment')}; one is lost, but the later ones still arrive and each triggers a duplicate ACK. After 3 duplicates TCP resends the missing segment at once (fast retransmit). Reno halves instead of starting over: ssthresh = max(2, ⌊${r.cwnd} / 2⌋) = ${after.ssthresh}, cwnd = ${after.cwnd} – data is clearly still flowing.`
            : `Round ${r.round}: TCP sends ${plural(r.cwnd, 'segment')}; one is lost and 3 duplicate ACKs arrive. Tahoe resends it and reacts as to a timeout: ssthresh = max(2, ⌊${r.cwnd} / 2⌋) = ${after.ssthresh}, cwnd = 1.`,
          5,
          { round: r.round, cwnd: r.cwnd, 'new ssthresh': after.ssthresh, 'new cwnd': after.cwnd },
        );
      } else if (r.cwnd < r.ssthresh) {
        t.snap(
          `Round ${r.round}: send ${plural(r.cwnd, 'segment')}; all are acknowledged. cwnd ${r.cwnd} < ssthresh ${r.ssthresh}, so this is slow start: every ACK adds one segment, which doubles the window – min(2 · ${r.cwnd}, ${r.ssthresh}) = ${after.cwnd}.`,
          2,
          { round: r.round, cwnd: r.cwnd, ssthresh: r.ssthresh, next: after.cwnd },
        );
      } else {
        t.snap(
          `Round ${r.round}: send ${plural(r.cwnd, 'segment')}; all are acknowledged. cwnd ${r.cwnd} ≥ ssthresh ${r.ssthresh}, so TCP is careful now: congestion avoidance adds just 1 → ${after.cwnd}.`,
          3,
          { round: r.round, cwnd: r.cwnd, ssthresh: r.ssthresh, next: after.cwnd },
        );
      }
    }
    const losses = rows.filter((r) => r.loss).length;
    const peak = Math.max(...rows.map((r) => r.cwnd));
    return t.finish(
      `${s.rounds} round trips, ${sent} segments sent – on average ${(sent / s.rounds).toFixed(1)} per round trip, with a peak window of ${peak}. ${losses ? `${plural(losses, 'loss', 'losses')} cut the window each time; ${s.variant === 'reno' ? 'Reno halves on duplicate ACKs, which gives the typical saw tooth' : 'Tahoe always restarts at 1, so it spends more rounds climbing back'}.` : 'Without losses the window keeps growing; a real network would soon drop a segment and stop it.'} This additive increase, multiplicative decrease (AIMD) is what makes many TCP connections share a link fairly.`,
      1,
      { rounds: s.rounds, sent, peak, losses },
    );
  },
};
