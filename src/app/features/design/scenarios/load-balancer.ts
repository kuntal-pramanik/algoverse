import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel, inColumn } from './cluster';

type Mode = 'rr' | 'weighted' | 'least';

const CODE: Record<Mode, readonly string[]> = {
  rr: [
    'for each request r (one per second):',
    '  finished requests free their server',
    '  i ← next server after the last one, skipping servers that are down',
    '  send r to server i',
    'a server goes down: send its open requests again',
  ],
  weighted: [
    'for each request r (one per second):',
    '  finished requests free their server',
    '  every live server: current += weight; pick the largest current',
    '  picked.current −= total weight; send r to it',
    'a server goes down: send its open requests again',
  ],
  least: [
    'for each request r (one per second):',
    '  finished requests free their server',
    '  pick the live server with the fewest open requests',
    '  send r to it',
    'a server goes down: send its open requests again',
  ],
};

const INTRO: Record<Mode, string> = {
  rr: 'Round robin hands requests to the servers in turn: S1, S2, S3, S1… Simple and fair in count – but it ignores how long each request keeps a server busy.',
  weighted:
    'Weighted round robin gives a bigger server more turns: with weights 3, 1, 1, S1 gets three of every five requests, spread out rather than in a row.',
  least:
    'Least connections looks at the servers first and sends each request to the one with the fewest requests still open. Long requests no longer pile up on one machine.',
};

interface Job {
  readonly id: number;
  readonly length: number;
  server: number;
  end: number;
  done: boolean;
}

export const LOAD_BALANCER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'load-balancer',
  legend: [
    { state: 'active', label: 'Request on its way' },
    { state: 'found', label: 'Chosen server' },
    { state: 'frontier', label: 'Open requests' },
    { state: 'removed', label: 'Server down' },
    { state: 'sorted', label: 'Finished' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Strategy',
      kind: 'choice',
      default: 'rr',
      options: [
        { id: 'rr', label: 'Round robin' },
        { id: 'weighted', label: 'Weighted' },
        { id: 'least', label: 'Least connections' },
      ],
    },
    {
      id: 'jobs',
      label: 'Request lengths (seconds)',
      kind: 'text',
      default: '6, 1, 1, 6, 1, 1, 6, 1, 1, 2, 1, 1',
    },
    { id: 'servers', label: 'Servers', kind: 'number', default: '3', min: 2, max: 5 },
    { id: 'weights', label: 'Weights (weighted only)', kind: 'text', default: '3, 1, 1' },
    {
      id: 'down',
      label: 'Server that fails (0 = none)',
      kind: 'number',
      default: '0',
      min: 0,
      max: 5,
    },
  ],
  examples: [
    {
      label: 'A server fails',
      values: { mode: 'least', jobs: '3, 2, 4, 1, 3, 2, 1, 2, 3, 1', servers: '3', down: '2' },
    },
    {
      label: 'One big server',
      values: { mode: 'weighted', jobs: '2, 2, 2, 2, 2, 2, 2, 2, 2, 2', weights: '3, 1, 1' },
    },
  ],
  help: 'One request arrives every second. A request keeps its server busy for its length. A failing server goes down halfway through the run.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => {
    const servers = randomInt(rand, 2, 4);
    return {
      ...v,
      servers: String(servers),
      jobs: Array.from(
        { length: randomInt(rand, 8, 14) },
        () => [1, 1, 1, 2, 3, 6][randomInt(rand, 0, 5)],
      ).join(', '),
      weights: Array.from({ length: servers }, () => randomInt(rand, 1, 4)).join(', '),
      down: String(rand() < 0.5 ? 0 : randomInt(rand, 1, servers)),
    };
  },
  run: (v) => {
    const m = mode(v['mode']);
    const lengths = parseInts(v['jobs'], { what: 'request lengths', maxCount: 16, lo: 1, hi: 9 });
    const n = parseOneInt(v['servers'], 'the number of servers', 2, 5);
    const weights =
      m === 'weighted'
        ? parseInts(v['weights'], { what: 'weights', maxCount: 5, lo: 1, hi: 9 })
        : Array.from({ length: n }, () => 1);
    if (weights.length !== n)
      throw new InputError(`Give one weight per server: ${n} weights for ${n} servers.`);
    const down = parseOneInt(v['down'], 'the server that fails', 0, 5);
    if (down > n) throw new InputError(`There is no server S${down}; there are only ${n}.`);
    const failAt = down ? Math.ceil(lengths.length / 2) : -1;

    const names = Array.from({ length: n }, (_, i) => `S${i + 1}`);
    const alive = names.map(() => true);
    const current = names.map(() => 0);
    const served = names.map(() => 0);
    const jobs: Job[] = lengths.map((length, id) => ({
      id,
      length,
      server: -1,
      end: -1,
      done: false,
    }));
    let last = -1;
    let peak = 0;
    let lost = 0;
    let now = 0;
    let focus = -1;
    let picked = -1;
    let flying: Message[] = [];
    const open = (s: number) => jobs.filter((j) => j.server === s && !j.done).length;

    const spots = inColumn(n, 330, 0, 92);
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'time', value: `${now} s` },
        { label: 'sent', value: jobs.filter((j) => j.server >= 0).length },
        { label: 'most open on one server', value: peak },
      ],
      panels: [
        clusterPanel(
          'clients → load balancer → servers',
          [
            { id: 'C', x: -90, y: 0, label: 'users', round: true },
            { id: 'LB', x: 110, y: 0, label: 'LB', width: 62 },
            ...names.map((name, s) => ({
              id: name,
              ...spots[s],
              label: name,
              width: 70,
              badge: m === 'weighted' ? `w ${weights[s]}` : undefined,
              sub: alive[s] ? `${open(s)} open · ${served[s]} done` : 'down',
              state: (!alive[s]
                ? 'removed'
                : s === picked
                  ? 'found'
                  : open(s)
                    ? 'frontier'
                    : undefined) as VisualState | undefined,
            })),
          ],
          [
            { from: 'C', to: 'LB', directed: true },
            ...names.map((name, s) => ({
              from: 'LB',
              to: name,
              directed: true,
              dashed: !alive[s],
              state: (!alive[s] ? 'muted' : s === picked ? 'active' : undefined) as
                VisualState | undefined,
            })),
          ],
          flying,
        ),
        cellsPanel(
          'requests (length in seconds, server below)',
          lengths,
          Object.fromEntries(
            jobs.map((j): [number, VisualState | undefined] => [
              j.id,
              j.id === focus
                ? 'active'
                : j.done
                  ? 'sorted'
                  : j.server >= 0
                    ? 'frontier'
                    : undefined,
            ]),
          ),
          focus >= 0 ? [{ index: focus, label: 'now', tone: 'active' }] : [],
          jobs.map((j) => (j.server >= 0 ? names[j.server] : '')),
        ),
      ],
    }));

    const choose = (): number => {
      const live = names.map((_, s) => s).filter((s) => alive[s]);
      if (m === 'least') {
        let best = live[0];
        for (const s of live) if (open(s) < open(best)) best = s;
        return best;
      }
      if (m === 'weighted') {
        const total = live.reduce((sum, s) => sum + weights[s], 0);
        for (const s of live) current[s] += weights[s];
        let best = live[0];
        for (const s of live) if (current[s] > current[best]) best = s;
        current[best] -= total;
        return best;
      }
      let s = last;
      do s = (s + 1) % n;
      while (!alive[s]);
      return s;
    };
    const why = (s: number): string => {
      if (m === 'least')
        return `Open requests: ${names
          .map((name, i) => (alive[i] ? `${name} ${open(i)}` : `${name} down`))
          .join(
            ', ',
          )}. ${names[s]} has the fewest${names.filter((_, i) => alive[i] && open(i) === open(s)).length > 1 ? ' (a tie goes to the first)' : ''}.`;
      if (m === 'weighted')
        return `Counters after adding the weights: ${names
          .map((name, i) =>
            alive[i] ? `${name} ${current[i] + (i === s ? weightSum() : 0)}` : `${name} down`,
          )
          .join(', ')}. ${names[s]} has the largest and pays back ${weightSum()}.`;
      return `The last request went to ${last >= 0 ? names[last] : 'nobody'}, so it is ${names[s]}'s turn.`;
    };
    const weightSum = () => names.reduce((sum, _, s) => sum + (alive[s] ? weights[s] : 0), 0);
    const send = (job: Job, line: number, note: string): void => {
      const s = choose();
      // explain with the counts as they were when the choice was made
      const reason = why(s);
      picked = s;
      job.server = s;
      job.end = now + job.length;
      last = s;
      flying = [{ id: job.id, from: 'LB', to: names[s], label: `r${job.id + 1}`, at: 0.55 }];
      peak = Math.max(peak, open(s));
      t.snap(
        `${note} ${reason} It goes to ${names[s]}, which now has ${plural(open(s), 'open request')}.`,
        line,
        {
          request: job.id + 1,
          length: job.length,
          server: names[s],
          open: open(s),
        },
      );
      flying = [];
    };

    t.snap(
      `Goal: spread ${plural(lengths.length, 'request')} over ${n} servers so that no server is swamped while another sits idle. ${INTRO[m]}`,
      -1,
      { servers: n, requests: lengths.length },
    );
    for (const job of jobs) {
      now = job.id;
      picked = -1;
      focus = -1;
      const finished = jobs.filter((j) => !j.done && j.server >= 0 && j.end <= now);
      if (finished.length) {
        finished.forEach((j) => (j.done = true));
        finished.forEach((j) => served[j.server]++);
        t.snap(
          `${now} s: ${finished.map((j) => `r${j.id + 1} on ${names[j.server]}`).join(', ')} ${finished.length === 1 ? 'is' : 'are'} finished, which frees ${finished.length === 1 ? 'its server' : 'their servers'}.`,
          1,
          { time: now, finished: finished.length },
        );
      }
      if (job.id === failAt) {
        const s = down - 1;
        alive[s] = false;
        const orphans = jobs.filter((j) => j.server === s && !j.done);
        t.snap(
          `${now} s: ${names[s]} crashes! The load balancer notices because its health check gets no answer. ${orphans.length ? `${plural(orphans.length, 'open request')} (${orphans.map((j) => `r${j.id + 1}`).join(', ')}) ${orphans.length === 1 ? 'was' : 'were'} lost and must be sent again.` : 'Luckily it had no open requests.'}`,
          4,
          { down: names[s], lost: orphans.length },
        );
        lost += orphans.length;
        for (const o of orphans) {
          focus = o.id;
          o.server = -1;
          send(o, 4, `Send r${o.id + 1} again.`);
        }
      }
      focus = job.id;
      send(
        job,
        CODE[m].length - 2,
        `${now} s: request r${job.id + 1} arrives and keeps a server busy for ${plural(job.length, 'second')}.`,
      );
    }
    focus = -1;
    picked = -1;
    const counts = names.map((_, s) => jobs.filter((j) => j.server === s).length);
    const work = names.map((_, s) =>
      jobs.filter((j) => j.server === s).reduce((sum, j) => sum + j.length, 0),
    );
    return t.finish(
      `All requests are placed. Requests per server: ${names.map((name, s) => `${name} ${counts[s]}`).join(', ')}; seconds of work: ${names.map((name, s) => `${name} ${work[s]}`).join(', ')}. At worst one server had ${plural(peak, 'open request')} at once${lost ? `, and ${plural(lost, 'request')} had to be sent again after the crash` : ''}.`,
      0,
      {
        peak,
        resent: lost,
        assign: jobs.map((j) => j.server + 1).join(''),
      },
    );
  },
};

function mode(text: string | undefined): Mode {
  return text === 'weighted' || text === 'least' ? text : 'rr';
}
