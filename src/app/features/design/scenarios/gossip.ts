import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { BarsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, onCircle } from './cluster';

type Mode = 'push' | 'pushpull';

const MAX_ROUNDS = 30;

const CODE: Record<Mode, readonly string[]> = {
  push: [
    'node 1 learns the rumour',
    'each round: every informed node picks fanout random peers',
    '  and tells them the rumour (push)',
    '  a peer that did not know it is now informed',
    'until every live node is informed',
  ],
  pushpull: [
    'node 1 learns the rumour',
    'each round: every informed node picks fanout random peers',
    '  and tells them the rumour (push);',
    '  every uninformed node asks fanout random peers (pull)',
    '  anyone who heard it from an informed node is now informed',
    'until every live node is informed',
  ],
};

export const GOSSIP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'gossip',
  legend: [
    { state: 'found', label: 'Knows the rumour' },
    { state: 'new', label: 'Learnt it this round' },
    { state: 'active', label: 'Useful message' },
    { state: 'muted', label: 'Wasted message (already knew)' },
    { state: 'removed', label: 'Failed node / lost message' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Style',
      kind: 'choice',
      default: 'push',
      options: [
        { id: 'push', label: 'Push' },
        { id: 'pushpull', label: 'Push + pull' },
      ],
    },
    { id: 'n', label: 'Nodes', kind: 'number', default: '12', min: 4, max: 16 },
    {
      id: 'fanout',
      label: 'Fanout (peers per round)',
      kind: 'number',
      default: '1',
      min: 1,
      max: 4,
    },
    { id: 'seed', label: 'Seed (who picks whom)', kind: 'number', default: '3', min: 1, max: 999 },
    { id: 'failed', label: 'Failed nodes (e.g. 4, 9; 0 = none)', kind: 'text', default: '0' },
  ],
  examples: [
    { label: '16 nodes, fanout 2', values: { n: '16', fanout: '2', seed: '5', failed: '0' } },
    { label: 'Two nodes failed', values: { n: '12', fanout: '2', seed: '8', failed: '4, 9' } },
  ],
  help: 'Node 1 starts the rumour. Each round, every node that knows it tells "fanout" peers picked at random (it does not know who already knows, or who is down). Push + pull also lets uninformed nodes ask.',
  code: (v) => CODE[modeOf(v['mode'])],
  random: (rand, v) => {
    const n = randomInt(rand, 4, 16);
    const failed = rand() < 0.5 ? '0' : String(randomInt(rand, 2, n));
    return {
      ...v,
      mode: rand() < 0.5 ? 'push' : 'pushpull',
      n: String(n),
      fanout: String(randomInt(rand, 1, 3)),
      seed: String(randomInt(rand, 1, 999)),
      failed,
    };
  },
  run: (v) => {
    const mode = modeOf(v['mode']);
    const n = parseOneInt(v['n'], 'the number of nodes', 4, 16);
    const fanout = parseOneInt(v['fanout'], 'the fanout', 1, 4);
    const seed = parseOneInt(v['seed'], 'the seed', 1, 999);
    const failedList = parseInts(v['failed'], {
      what: 'failed nodes',
      maxCount: 8,
      lo: 0,
      hi: 16,
    }).filter((x) => x !== 0);
    for (const f of failedList) {
      if (f === 1) throw new InputError('Node 1 starts the rumour, so it cannot be a failed node.');
      if (f > n) throw new InputError(`There is no node ${f}; there are only ${n}.`);
    }
    const down = new Set(failedList.map((f) => f - 1));
    if (n - down.size < 2) throw new InputError('Leave at least two live nodes.');
    const live = n - down.size;
    const rand = seededRandom(seed);

    const known = new Array<boolean>(n).fill(false);
    known[0] = true;
    let fresh = new Set<number>([0]);
    let flying: Message[] = [];
    let links: Link[] = [];
    const informed: number[] = [1];
    const perRound: number[] = [];
    let round = 0;
    let total = 0;
    let wasted = 0;
    const name = (i: number) => `N${i + 1}`;

    const spots = onCircle(n, 0, 0, n > 10 ? 170 : 140);
    const bars = (
      label: string,
      values: readonly number[],
      max: number,
      first: number,
    ): BarsPanel => ({
      kind: 'bars',
      label,
      bars: values.map((value, i) => ({
        id: i,
        value,
        caption: `r${first + i}`,
        state: i === values.length - 1 ? 'active' : undefined,
      })),
      max,
      height: 130,
    });
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'round', value: round },
        { label: 'informed', value: `${known.filter(Boolean).length} / ${live}` },
        { label: 'messages', value: total },
        { label: 'log₂ n', value: Math.log2(n).toFixed(1) },
      ],
      panels: [
        clusterPanel(
          `${n} nodes (rumour starts at node 1)`,
          Array.from({ length: n }, (_, i): Box => ({
            id: name(i),
            ...spots[i],
            label: String(i + 1),
            round: true,
            state: (down.has(i)
              ? 'removed'
              : fresh.has(i) && round > 0
                ? 'new'
                : known[i]
                  ? 'found'
                  : undefined) as VisualState | undefined,
          })),
          links,
          flying,
          20,
        ),
        bars('informed nodes after each round (r0 = start)', informed, n, 0),
        bars(
          'messages per round',
          perRound.length ? perRound : [0],
          Math.max(4, n * fanout * (mode === 'pushpull' ? 2 : 1)),
          1,
        ),
      ],
    }));

    t.snap(
      `Goal: spread one piece of news (a rumour) to all ${live} live nodes without a central server. Each round, every node that knows it tells ${plural(fanout, 'random peer')}${mode === 'pushpull' ? ', and every node that does not know it asks ' + plural(fanout, 'random peer') : ''}. The informed group roughly ${fanout === 1 && mode === 'push' ? 'doubles' : 'multiplies'} each round, so about log₂ ${n} ≈ ${Math.log2(n).toFixed(1)} rounds should be enough – plus a few to find the last stragglers.`,
      0,
      { nodes: n, live, fanout },
    );

    const pick = (self: number): number[] => {
      const others = Array.from({ length: n }, (_, i) => i).filter((i) => i !== self);
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      return others.slice(0, fanout);
    };

    while (known.filter(Boolean).length < live && round < MAX_ROUNDS) {
      round++;
      const before = known.slice();
      const sends: { from: number; to: number; kind: 'push' | 'pull' }[] = [];
      for (let i = 0; i < n; i++) {
        if (down.has(i)) continue;
        if (before[i]) for (const to of pick(i)) sends.push({ from: i, to, kind: 'push' });
        else if (mode === 'pushpull')
          for (const to of pick(i)) sends.push({ from: i, to, kind: 'pull' });
      }
      const learnt = new Set<number>();
      let useful = 0;
      let lost = 0;
      flying = sends.map((s, k) => {
        let state: VisualState;
        if (down.has(s.to)) {
          state = 'removed';
          lost++;
        } else if (s.kind === 'push') {
          state = before[s.to] ? 'muted' : 'active';
          if (!before[s.to] && !learnt.has(s.to)) {
            learnt.add(s.to);
            useful++;
          }
        } else {
          // a pull only helps when the asked peer knew the rumour at the start of the round
          state = before[s.to] ? 'active' : 'muted';
          if (before[s.to] && !learnt.has(s.from)) {
            learnt.add(s.from);
            useful++;
          }
        }
        return {
          id: `r${round}m${k}`,
          from: name(s.from),
          to: name(s.to),
          label: s.kind === 'push' ? '!' : '?',
          at: 0.55,
          state,
        };
      });
      links = sends.map((s) => ({
        from: name(s.from),
        to: name(s.to),
        directed: true,
        dashed: true,
        state: 'muted' as const,
      }));
      const pushes = sends.filter((s) => s.kind === 'push').length;
      const pulls = sends.length - pushes;
      total += sends.length;
      wasted += sends.length - useful;
      perRound.push(sends.length);
      t.snap(
        `Round ${round}: ${plural(before.filter((x, i) => x && !down.has(i)).length, 'informed node')} ${before.filter((x, i) => x && !down.has(i)).length === 1 ? 'pushes' : 'push'} the rumour to ${fanout} random peer${fanout === 1 ? '' : 's'} each${pulls ? `, and the uninformed nodes send ${plural(pulls, 'question')}` : ''}: ${plural(sends.length, 'message')} in all. ${useful} of them ${useful === 1 ? 'brings' : 'bring'} the rumour to someone new; ${sends.length - useful - lost} ${sends.length - useful - lost === 1 ? 'is' : 'are'} wasted on nodes that already knew${pulls ? ' or that asked someone who did not know' : ''}${lost ? `, and ${lost} ${lost === 1 ? 'goes' : 'go'} to failed nodes and ${lost === 1 ? 'is' : 'are'} lost` : ''}.`,
        mode === 'pushpull' && pulls ? 3 : 2,
        { round, messages: sends.length, useful, wasted: sends.length - useful - lost, lost },
      );
      for (const i of learnt) known[i] = true;
      fresh = learnt;
      flying = [];
      links = [];
      const count = known.filter(Boolean).length;
      informed.push(count);
      t.snap(
        `After round ${round}: ${
          learnt.size
            ? `node${learnt.size === 1 ? '' : 's'} ${[...learnt]
                .sort((a, b) => a - b)
                .map((i) => i + 1)
                .join(', ')} learnt the rumour`
            : 'nobody new learnt it (all picks hit nodes that knew it or are down)'
        }. Informed: ${count - learnt.size} + ${learnt.size} = ${count} of ${live} live nodes.`,
        mode === 'pushpull' ? 4 : 3,
        { round, informed: count, new: learnt.size },
      );
    }
    fresh = new Set();
    const all = known.filter(Boolean).length === live;
    return t.finish(
      all
        ? `Everyone live knows it after ${plural(round, 'round')} (log₂ ${n} ≈ ${Math.log2(n).toFixed(1)}). ${total} messages were sent, ${wasted} of them wasted or lost – gossip pays with duplicates for needing no coordinator and shrugging off failed nodes${down.size ? ` (${down.size} here)` : ''}.`
        : `After ${MAX_ROUNDS} rounds ${known.filter(Boolean).length} of ${live} live nodes know it; ${total} messages were sent.`,
      CODE[mode].length - 1,
      { rounds: round, messages: total, wasted, informed: known.filter(Boolean).length },
    );
  },
};

function modeOf(text: string | undefined): Mode {
  return text === 'pushpull' ? text : 'push';
}
