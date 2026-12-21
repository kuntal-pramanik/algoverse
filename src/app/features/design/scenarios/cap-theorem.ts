import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel } from './cluster';

type Mode = 'cp' | 'ap';

const CODE: Record<Mode, readonly string[]> = {
  cp: [
    'a request arrives at a replica',
    'can it reach a majority of the replicas (itself included)?',
    '  yes: write or read through the majority → always the latest value',
    '  no: refuse with an error (or time out) → consistent, not available',
    'the network heals: the cut-off replicas copy what they missed',
  ],
  ap: [
    'a request arrives at a replica',
    'answer from the local copy, whatever the network does',
    '  write: keep it locally with a timestamp; copy it if the network allows',
    '  read: return the local value – it may be stale',
    'the network heals: compare timestamps, the last writer wins',
  ],
};

interface Copy {
  value: number;
  /** Time of the write that produced this value (0 = the starting value). */
  at: number;
}

export const CAP_THEOREM: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'cap-theorem',
  legend: [
    { state: 'active', label: 'Request on its way' },
    { state: 'found', label: 'Answered with the latest value' },
    { state: 'swap', label: 'Stale answer / conflicting copy' },
    { state: 'removed', label: 'Refused / cut link / lost write' },
    { state: 'muted', label: 'Cut off from the majority' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'When the network splits',
      kind: 'choice',
      default: 'cp',
      options: [
        { id: 'cp', label: 'CP: stay consistent' },
        { id: 'ap', label: 'AP: stay available' },
      ],
    },
    {
      id: 'cut',
      label: 'Network',
      kind: 'choice',
      default: 'cut',
      options: [
        { id: 'cut', label: 'Cut (partition)' },
        { id: 'ok', label: 'Healthy' },
      ],
    },
    {
      id: 'replicas',
      label: 'Replicas',
      kind: 'choice',
      default: '3',
      options: [
        { id: '2', label: '2' },
        { id: '3', label: '3' },
      ],
    },
    { id: 'a', label: 'Client A writes x =', kind: 'number', default: '7', min: 0, max: 999 },
    { id: 'b', label: 'Client B writes x =', kind: 'number', default: '9', min: 0, max: 999 },
  ],
  examples: [
    { label: 'AP: stale read and a lost write', values: { mode: 'ap', cut: 'cut' } },
    { label: 'CP with 2 replicas: nobody can work', values: { mode: 'cp', replicas: '2' } },
  ],
  help: 'x starts at 1 on every replica. Client A talks to N1, client B to N2. The cut separates N1 from the others. Each request takes one time step.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => {
    const a = randomInt(rand, 2, 99);
    return {
      ...v,
      a: String(a),
      b: String(a + randomInt(rand, 1, 50)),
    };
  },
  run: (v) => {
    const m = mode(v['mode']);
    const cut = v['cut'] !== 'ok';
    const n = v['replicas'] === '2' ? 2 : 3;
    const a = parseOneInt(v['a'], "client A's value", 0, 999);
    const b = parseOneInt(v['b'], "client B's value", 0, 999);
    const majority = Math.floor(n / 2) + 1;
    const names = Array.from({ length: n }, (_, i) => `N${i + 1}`);
    /** Side of the cut: N1 alone, the others together. */
    const side = (i: number) => (cut && i === 0 ? 0 : cut ? 1 : 0);
    const reach = (i: number) => names.filter((_, j) => side(j) === side(i)).length;
    const copies: Copy[] = names.map(() => ({ value: 1, at: 0 }));
    let now = 0;
    let latest: Copy = { value: 1, at: 0 };
    let healed = !cut;
    let refused = 0;
    let stale = 0;
    let lost = 0;
    let flying: Message[] = [];
    let marks: Record<number, VisualState> = {};
    const lostValues: number[] = [];

    const spots =
      n === 2
        ? [
            { x: -110, y: 0 },
            { x: 110, y: 0 },
          ]
        : [
            { x: -110, y: 0 },
            { x: 110, y: -70 },
            { x: 110, y: 70 },
          ];
    const t = new SceneTracer(() => {
      const boxes: Box[] = [
        { id: 'A', x: -290, y: 0, label: 'A', sub: 'client', round: true },
        { id: 'B', x: 290, y: n === 2 ? 0 : -70, label: 'B', sub: 'client', round: true },
        ...names.map((nm, i) => ({
          id: nm,
          ...spots[i],
          label: nm,
          width: 86,
          sub: `x = ${copies[i].value}`,
          badge: cut && !healed ? (reach(i) >= majority ? 'majority' : 'minority') : undefined,
          state:
            marks[i] ?? (m === 'cp' && cut && !healed && reach(i) < majority ? 'muted' : undefined),
        })),
      ];
      const links: Link[] = [
        { from: 'A', to: 'N1' },
        { from: 'B', to: 'N2' },
      ];
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const broken = !healed && side(i) !== side(j);
          links.push({
            from: names[i],
            to: names[j],
            dashed: broken,
            state: broken ? 'removed' : undefined,
            label: broken ? '✗' : undefined,
          });
        }
      return {
        chips: [
          { label: 'time', value: now },
          { label: 'network', value: healed ? (cut ? 'healed' : 'healthy') : 'cut' },
          { label: 'refused', value: refused },
          { label: 'stale reads', value: stale },
        ],
        panels: [
          clusterPanel('clients and replicas', boxes, links, flying),
          matrixPanel(
            'x on each replica',
            [copies.map((c) => c.value), copies.map((c) => (c.at ? `t${c.at}` : 'start'))],
            (_, c) =>
              copies[c].value === latest.value && copies[c].at === latest.at ? 'found' : 'swap',
            { rows: ['x', 'written'], cols: names, cellSize: 56 },
          ),
        ],
      };
    });

    t.snap(
      `Goal: see what a replicated database must give up when the network breaks. CAP: during a partition (P) a system can stay consistent (C – every read sees the latest write) or available (A – every request gets an answer), not both. ${
        m === 'cp'
          ? 'This one chooses CP: a replica that cannot reach a majority refuses rather than risk an old value.'
          : 'This one chooses AP: every replica keeps answering from its own copy, and conflicts are sorted out later.'
      }`,
      -1,
      { replicas: n, majority },
    );
    t.snap(
      cut
        ? `x = 1 on ${n === 2 ? 'both' : `all ${n}`} replicas. Then the link between N1 and ${names.slice(1).join(', ')} breaks: two groups that cannot talk to each other. N1 has ${plural(reach(0), 'replica')} on its side, ${names[1]} has ${reach(1)}; a majority is ${majority} of ${n}.`
        : `x = 1 on ${n === 2 ? 'both' : `all ${n}`} replicas and the network is healthy, so every replica can reach every other one.`,
      -1,
      { 'N1 side': reach(0), 'N2 side': reach(1), majority },
    );

    /** A write arriving at replica `at` from client `who`. */
    const write = (who: 'A' | 'B', at: number, value: number): void => {
      now++;
      const nm = names[at];
      flying = [{ id: `${who}w`, from: who, to: nm, label: `x=${value}`, at: 0.6 }];
      if (m === 'cp' && reach(at) < majority) {
        refused++;
        marks = { [at]: 'removed' };
        t.snap(
          `t${now}: ${who} writes x = ${value} at ${nm}. ${nm} reaches only ${plural(reach(at), 'replica')} (itself${reach(at) > 1 ? ' and its side' : ''}), fewer than the majority of ${majority}. It cannot be sure no one else is writing, so it refuses: ${who} gets an error. Consistent, but not available.`,
          3,
          { time: now, reachable: reach(at), majority, result: 'refused' },
        );
      } else {
        const mates = names.map((_, j) => j).filter((j) => side(j) === side(at));
        for (const j of mates) copies[j] = { value, at: now };
        latest = { value, at: now };
        marks = Object.fromEntries(mates.map((j) => [j, 'found' as VisualState]));
        const others = names.filter((_, j) => side(j) === side(at) && j !== at);
        t.snap(
          m === 'cp'
            ? `t${now}: ${who} writes x = ${value} at ${nm}. ${nm} reaches ${reach(at)} of ${n} replicas – a majority of ${majority} – so the write is stored on ${mates.map((j) => names[j]).join(', ')} and ${who} gets "ok".`
            : `t${now}: ${who} writes x = ${value} at ${nm}. AP answers at once: ${nm} keeps x = ${value} with timestamp t${now}${others.length ? ` and copies it to ${others.join(', ')}` : ''}${cut && !healed ? ', but the copies across the cut cannot get through' : ''}. ${who} gets "ok".`,
          2,
          { time: now, reachable: reach(at), majority, result: 'ok' },
        );
      }
      flying = [];
      marks = {};
    };
    /** A read arriving at replica `at` from client `who`. */
    const read = (who: 'A' | 'B', at: number): void => {
      now++;
      const nm = names[at];
      flying = [{ id: `${who}r`, from: who, to: nm, label: '?', at: 0.6 }];
      if (m === 'cp' && reach(at) < majority) {
        refused++;
        marks = { [at]: 'removed' };
        t.snap(
          `t${now}: ${who} reads x at ${nm}. ${nm} holds x = ${copies[at].value}, but it cannot reach a majority to check that nothing newer exists, so it refuses (time-out). ${copies[at].value !== latest.value ? `Good thing: the latest value is ${latest.value}.` : 'No answer is better than a possibly old one.'}`,
          3,
          { time: now, reachable: reach(at), majority, result: 'refused' },
        );
      } else {
        const value = copies[at].value;
        const fresh = value === latest.value && copies[at].at === latest.at;
        if (!fresh) stale++;
        marks = { [at]: fresh ? 'found' : 'swap' };
        flying = [{ id: `${who}r`, from: who, to: nm, label: `x=${value}`, at: 0.3 }];
        t.snap(
          `t${now}: ${who} reads x at ${nm} and gets x = ${value}. ${
            fresh
              ? m === 'cp'
                ? `${nm} reached a majority, so this is the latest committed value.`
                : 'That is the latest write.'
              : `Stale! The latest write was x = ${latest.value} at t${latest.at}, on the other side of the cut. AP gave an answer, but not the newest one.`
          }`,
          m === 'cp' ? 2 : 3,
          { time: now, read: value, latest: latest.value, stale: fresh ? 'no' : 'yes' },
        );
      }
      flying = [];
      marks = {};
    };

    write('A', 0, a);
    read('B', 1);
    write('B', 1, b);
    read('A', 0);

    if (cut) {
      now++;
      healed = true;
      if (m === 'cp') {
        const behind = names.filter(
          (_, i) => copies[i].value !== latest.value || copies[i].at !== latest.at,
        );
        for (let i = 0; i < n; i++) copies[i] = { ...latest };
        marks = Object.fromEntries(names.map((_, i) => [i, 'found' as VisualState]));
        t.snap(
          `t${now}: the network heals. ${behind.length ? `${behind.join(', ')} ${behind.length === 1 ? 'was' : 'were'} cut off and copies the latest value, x = ${latest.value}, from the majority.` : 'No write succeeded during the cut, so there is nothing to copy.'} No write had to be thrown away: the refused requests were the price.`,
          4,
          { time: now, x: latest.value },
        );
      } else {
        const winner = copies.reduce((x, y) => (y.at > x.at ? y : x), copies[0]);
        const losers = [
          ...new Set(copies.filter((c) => c.at !== winner.at && c.at > 0).map((c) => c.value)),
        ];
        lost = losers.length;
        lostValues.push(...losers);
        marks = Object.fromEntries(
          names.map((_, i) => [
            i,
            (copies[i].at === winner.at ? 'found' : 'removed') as VisualState,
          ]),
        );
        t.snap(
          `t${now}: the network heals and the replicas compare their copies: ${names.map((nm, i) => `${nm} x = ${copies[i].value} (t${copies[i].at})`).join(', ')}. They disagree – both sides accepted writes. Last writer wins: t${winner.at} is newer, so x = ${winner.value} everywhere${losers.length ? `, and the write x = ${losers.join(', ')} is thrown away although its client was told "ok"` : ''}.`,
          4,
          { time: now, winner: winner.value, 'writes lost': lost },
        );
        for (let i = 0; i < n; i++) copies[i] = { ...winner };
        latest = { ...winner };
      }
      marks = {};
    }

    return t.finish(
      cut
        ? m === 'cp'
          ? `CP during the partition: ${plural(refused, 'request')} of 4 refused, ${plural(stale, 'stale read')}, no write lost. ${refused === 4 ? `With ${n} replicas neither side has a majority, so nobody could work.` : 'The majority side kept working; only the cut-off replica said no.'} Final x = ${latest.value} everywhere.`
          : `AP during the partition: every request was answered, but ${plural(stale, 'read')} ${stale === 1 ? 'was' : 'were'} stale and ${plural(lost, 'write')} (x = ${lostValues.join(', ') || '–'}) ${lost === 1 ? 'was' : 'were'} lost when the copies were merged. Final x = ${latest.value} everywhere.`
        : `No partition: all 4 requests were answered with the latest data – consistent and available at the same time. CAP only forces a choice while the network is cut. Final x = ${latest.value}.`,
      -1,
      { refused, 'stale reads': stale, 'writes lost': lost, x: latest.value },
    );
  },
};

function mode(text: string | undefined): Mode {
  return text === 'ap' ? 'ap' : 'cp';
}
