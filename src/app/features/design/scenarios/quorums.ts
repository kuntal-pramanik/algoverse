import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt, shuffle } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel, onCircle } from './cluster';

const CODE = [
  'write(x): version ← version + 1; send (x, version) to every live replica',
  '  fewer than W replicas up: the write fails',
  '  wait for W acks, then tell the client "ok"',
  'read: ask R live replicas',
  '  fewer than R replicas up: the read fails',
  '  take the answer with the highest version',
  '  read repair: send that version to the replicas that were behind',
];

interface Replica {
  version: number;
  value: number;
}

/** Reads "4, 5" (or "none") as the replicas that are down. */
function parseDown(text: string | undefined, n: number): number[] {
  const t = (text ?? '').trim().toLowerCase();
  if (t === '' || t === 'none' || t === '-' || t === '0') return [];
  const down = parseInts(t, { what: 'replicas that are down', maxCount: n, lo: 1, hi: n });
  const twice = down.find((d, i) => down.indexOf(d) !== i);
  if (twice !== undefined) throw new InputError(`Replica ${twice} is listed twice as down.`);
  return down;
}

export const QUORUMS: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'quorums',
  legend: [
    { state: 'new', label: 'Stored the write (acked)' },
    { state: 'frontier', label: 'Asked by the read' },
    { state: 'found', label: 'Holds the latest version' },
    { state: 'swap', label: 'Answered with an old version' },
    { state: 'removed', label: 'Replica down' },
  ],
  fields: [
    { id: 'n', label: 'Replicas N', kind: 'number', default: '5', min: 3, max: 7 },
    { id: 'w', label: 'Write quorum W', kind: 'number', default: '3', min: 1, max: 7 },
    { id: 'r', label: 'Read quorum R', kind: 'number', default: '3', min: 1, max: 7 },
    { id: 'down', label: 'Replicas down (e.g. 4, 5)', kind: 'text', default: 'none' },
    { id: 'writes', label: 'Values written, in order', kind: 'text', default: '20, 35' },
    {
      id: 'pick',
      label: 'Who answers first',
      kind: 'choice',
      default: 'worst',
      options: [
        { id: 'worst', label: 'Worst case' },
        { id: 'random', label: 'Random' },
      ],
    },
    {
      id: 'repair',
      label: 'Read repair',
      kind: 'choice',
      default: 'on',
      options: [
        { id: 'on', label: 'On' },
        { id: 'off', label: 'Off' },
      ],
    },
    { id: 'seed', label: 'Seed (random only)', kind: 'number', default: '7', min: 1, max: 9999 },
  ],
  examples: [
    { label: 'Stale read (R + W ≤ N)', values: { w: '2', r: '2' } },
    { label: 'Too many replicas down', values: { w: '3', r: '2', down: '2, 4, 5' } },
    { label: 'Fast reads: W = N, R = 1', values: { w: '5', r: '1' } },
  ],
  help: 'Every replica starts with x = 10 (version 1). "Worst case" lets the write reach the first live replicas and the read ask the most out-of-date ones – the worst the network could do.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 3, 7);
    const downCount = randomInt(rand, 0, 2);
    const down = shuffle(
      Array.from({ length: n }, (_, i) => i + 1),
      randomInt(rand, 1, 9999),
    ).slice(0, downCount);
    return {
      ...v,
      n: String(n),
      w: String(randomInt(rand, 1, n)),
      r: String(randomInt(rand, 1, n)),
      down: down.length ? down.join(', ') : 'none',
      writes: Array.from({ length: randomInt(rand, 1, 3) }, () => randomInt(rand, 11, 99)).join(
        ', ',
      ),
      seed: String(randomInt(rand, 1, 9999)),
    };
  },
  run: (v) => {
    const n = parseOneInt(v['n'], 'the number of replicas N', 3, 7);
    const w = parseOneInt(v['w'], 'the write quorum W', 1, n);
    const r = parseOneInt(v['r'], 'the read quorum R', 1, n);
    const down = new Set(parseDown(v['down'], n).map((d) => d - 1));
    const writes = parseInts(v['writes'], {
      what: 'values to write',
      maxCount: 3,
      lo: -99,
      hi: 999,
    });
    const worst = v['pick'] !== 'random';
    const repair = v['repair'] !== 'off';
    const seed = worst ? 1 : parseOneInt(v['seed'], 'the seed', 1, 9999);

    const nodes: Replica[] = Array.from({ length: n }, () => ({ version: 1, value: 10 }));
    const live = nodes.map((_, i) => i).filter((i) => !down.has(i));
    const name = (i: number) => `N${i + 1}`;
    const names = (list: Iterable<number>) => [...list].map(name).join(', ') || 'none';
    let latest = { version: 1, value: 10 };
    let version = 1;
    let acked = new Set<number>();
    let asked = new Set<number>();
    let answered = false;
    let flying: Message[] = [];
    let okWrites = 0;
    let failedWrites = 0;
    let shuffles = seed;

    const spots = onCircle(n, 0, 0, 150);
    const nodeState = (i: number): VisualState | undefined => {
      if (down.has(i)) return 'removed';
      if (answered && asked.has(i)) return nodes[i].version === latest.version ? 'found' : 'swap';
      if (asked.has(i)) return 'frontier';
      if (acked.has(i)) return 'new';
      return undefined;
    };
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'N', value: n },
        { label: 'W', value: w },
        { label: 'R', value: r },
        { label: 'R + W', value: `${r + w} ${r + w > n ? '>' : '≤'} ${n}` },
        { label: 'up', value: live.length },
      ],
      panels: [
        clusterPanel(
          'coordinator and replicas',
          [
            { id: 'C', x: 0, y: 0, label: 'coordinator', width: 104 },
            ...nodes.map((node, i) => ({
              id: name(i),
              ...spots[i],
              label: name(i),
              width: 78,
              sub: down.has(i) ? 'down' : `v${node.version} · x=${node.value}`,
              state: nodeState(i),
            })),
          ],
          nodes.map((_, i) => ({
            from: 'C',
            to: name(i),
            dashed: down.has(i),
            state: (down.has(i) ? 'muted' : undefined) as VisualState | undefined,
          })),
          flying,
        ),
        matrixPanel(
          'what each replica holds',
          [nodes.map((x) => `v${x.version}`), nodes.map((x) => x.value)],
          (_, c) =>
            down.has(c) ? 'removed' : nodes[c].version === latest.version ? 'found' : undefined,
          { rows: ['version', 'x'], cols: nodes.map((_, i) => name(i)), cellSize: 46 },
        ),
      ],
    }));
    const pickFrom = (list: number[], count: number, stalestFirst: boolean): number[] => {
      if (!worst) return shuffle(list, shuffles++ * 31 + 5).slice(0, count);
      const order = stalestFirst
        ? [...list].sort((a, b) => nodes[a].version - nodes[b].version || a - b)
        : [...list];
      return order.slice(0, count);
    };

    t.snap(
      `Goal: keep x on N = ${n} replicas so that a read sees the latest write, even with replicas down. A write waits for W = ${w} acks and a read for R = ${r} answers. ${
        r + w > n
          ? `R + W = ${r + w} > ${n}, so any ${w} writers and any ${r} readers share at least ${plural(r + w - n, 'replica')}: the read always meets the newest version.`
          : `R + W = ${r + w} ≤ ${n}, so a read set and a write set can miss each other completely – a read may return an old value.`
      }`,
      -1,
      { N: n, W: w, R: r, 'R + W': r + w },
    );
    t.snap(
      `Every replica holds x = 10 as version 1. ${
        down.size
          ? `${names(down)} ${down.size === 1 ? 'is' : 'are'} down, so only ${plural(live.length, 'replica')} can answer.`
          : 'All replicas are up.'
      }`,
      -1,
      { up: live.length, down: down.size },
    );

    for (const value of writes) {
      acked = new Set();
      asked = new Set();
      if (live.length < w) {
        failedWrites++;
        t.snap(
          `Write x = ${value}: only ${plural(live.length, 'replica')} ${live.length === 1 ? 'is' : 'are'} up, but W = ${w} acks are needed. The write cannot succeed, so the client gets an error and x stays ${latest.value}. Consistency is kept, but writes are unavailable.`,
          1,
          { value, up: live.length, W: w, result: 'failed' },
        );
        continue;
      }
      version += 1;
      flying = live.map((i) => ({
        id: `w${version}-${i}`,
        from: 'C',
        to: name(i),
        label: `v${version}`,
        at: 0.45,
      }));
      t.snap(
        `Write x = ${value} as version ${version}. The coordinator sends it to all ${plural(live.length, 'live replica')} (${names(live)}) and will answer the client after W = ${w} acks.`,
        0,
        { value, version, sent: live.length },
      );
      const got = pickFrom(live, w, false);
      for (const i of got) nodes[i] = { version, value };
      acked = new Set(got);
      latest = { version, value };
      okWrites++;
      const slow = live.filter((i) => !acked.has(i));
      flying = got.map((i) => ({
        id: `w${version}-${i}`,
        from: 'C',
        to: name(i),
        label: 'ack',
        at: 0.2,
        state: 'new',
      }));
      t.snap(
        `${names(got)} store v${version} and ack – that is W = ${w}, so the client hears "ok". ${
          slow.length
            ? `The copies to ${names(slow)} are delayed by the network, so when the read comes they still hold ${slow.map((i) => `${name(i)} v${nodes[i].version}`).join(', ')}.`
            : 'Every live replica got it.'
        }${down.size ? ` ${names(down)} ${down.size === 1 ? 'is' : 'are'} down and miss${down.size === 1 ? 'es' : ''} it.` : ''}`,
        2,
        { version, acks: w, behind: n - w },
      );
      flying = [];
    }
    acked = new Set();

    // the read
    let readValue: number | null = null;
    let readVersion = 0;
    let fresh = false;
    let repaired = 0;
    if (live.length < r) {
      t.snap(
        `Read x: only ${plural(live.length, 'replica')} ${live.length === 1 ? 'is' : 'are'} up, but R = ${r} answers are needed. The read fails rather than risk an old value.`,
        4,
        { up: live.length, R: r, result: 'failed' },
      );
    } else {
      const set = pickFrom(live, r, true);
      asked = new Set(set);
      flying = set.map((i) => ({ id: `r-${i}`, from: 'C', to: name(i), label: '?', at: 0.55 }));
      t.snap(
        `Read x: the coordinator asks R = ${r} live replicas and uses the first ${r} answers: ${names(set)}.${worst ? ' In the worst case these are the most out-of-date ones.' : ''}`,
        3,
        { asked: names(set) },
      );
      const best = set.reduce((a, b) => (nodes[b].version > nodes[a].version ? b : a), set[0]);
      readValue = nodes[best].value;
      readVersion = nodes[best].version;
      fresh = readVersion === latest.version;
      answered = true;
      flying = set.map((i) => ({
        id: `r-${i}`,
        from: 'C',
        to: name(i),
        label: `v${nodes[i].version}`,
        at: 0.25,
        state: nodes[i].version === latest.version ? 'found' : 'swap',
      }));
      const overlap = set.filter((i) => nodes[i].version === latest.version);
      t.snap(
        `Answers: ${set.map((i) => `${name(i)} v${nodes[i].version} (x=${nodes[i].value})`).join(', ')}. The highest version is v${readVersion}, so the read returns x = ${readValue}. ${
          fresh
            ? `That is the latest value${latest.version > 1 ? `: ${names(overlap)} took part in both the write and the read` : ''}.${r + w > n ? '' : ` R + W = ${r + w} ≤ ${n} promised nothing – the read was lucky.`}`
            : `Stale! The latest value is x = ${latest.value} (v${latest.version}), but none of the ${r} replicas asked has it: R + W = ${r + w} ≤ ${n} leaves room for the sets to miss each other.`
        }`,
        5,
        {
          'read version': readVersion,
          'latest version': latest.version,
          fresh: fresh ? 'yes' : 'no',
        },
      );
      flying = [];
      const behind = set.filter((i) => nodes[i].version < readVersion);
      if (repair && behind.length) {
        for (const i of behind) nodes[i] = { version: readVersion, value: readValue };
        repaired = behind.length;
        flying = behind.map((i) => ({
          id: `fix-${i}`,
          from: 'C',
          to: name(i),
          label: `v${readVersion}`,
          at: 0.6,
          state: 'new',
        }));
        t.snap(
          `Read repair: ${names(behind)} answered with an older version, so the coordinator sends ${behind.length === 1 ? 'it' : 'them'} v${readVersion} (x = ${readValue}). The next read is more likely to be up to date.`,
          6,
          { repaired },
        );
        flying = [];
      }
    }
    answered = false;
    asked = new Set();

    return t.finish(
      `${plural(okWrites, 'write')} succeeded${failedWrites ? `, ${failedWrites} failed` : ''}. ${
        readValue === null
          ? 'The read failed: too few replicas were up.'
          : `The read returned x = ${readValue} (v${readVersion}) – ${fresh ? 'the latest value' : `stale, the latest is x = ${latest.value}`}.`
      } With N = ${n}, W = ${w}, R = ${r}: ${r + w > n ? 'R + W > N, so reads always see the latest successful write' : 'R + W ≤ N, so reads may be stale'}; writes need ${w} of ${n} replicas up and reads ${r}.${repaired ? ` Read repair fixed ${plural(repaired, 'replica')}.` : ''}`,
      -1,
      {
        'R + W': r + w,
        N: n,
        read: readValue === null ? 'failed' : readValue,
        latest: latest.value,
        fresh: readValue === null ? 'no read' : fresh ? 'yes' : 'no',
        'writes ok': okWrites,
        'writes failed': failedWrites,
        repaired,
      },
    );
  },
};
