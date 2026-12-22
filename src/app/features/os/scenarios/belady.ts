import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { ScenePanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import {
  PAGE_POLICIES,
  PagePolicy,
  countFaults,
  parseRefs,
  randomRefs,
  refsField,
  runPaging,
} from './paging';

const SIZES = [1, 2, 3, 4, 5, 6, 7];

export const BELADY: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'belady-anomaly',
  legend: [
    { state: 'found', label: 'Hit' },
    { state: 'new', label: 'Page fault' },
    { state: 'removed', label: 'Only in the small memory' },
    { state: 'swap', label: 'More frames, more faults' },
  ],
  help: 'Both memories get the same requests. The large one has one frame more. Try the same input with LRU: the anomaly disappears.',
  fields: [
    { id: 'policy', label: 'Strategy', kind: 'choice', default: 'fifo', options: PAGE_POLICIES },
    refsField('1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5'),
    {
      id: 'size',
      label: 'Frames of the small memory',
      kind: 'number',
      default: '3',
      min: 1,
      max: 6,
    },
  ],
  examples: [
    { label: 'Same requests, LRU', values: { policy: 'lru' } },
    { label: 'A harmless input', values: { refs: '1, 2, 3, 1, 2, 4, 1, 2, 5, 1, 2, 3' } },
  ],
  code: () => [
    'for each requested page p',
    '  request p in the small memory (m frames)',
    '  request p in the large memory (m + 1 frames)',
    '  is everything in small also in large?',
    'count the faults for 1, 2, 3, … frames',
  ],
  random: (rand) => ({ refs: randomRefs(rand) }),
  run: (v) => {
    const refs = parseRefs(v['refs']);
    const m = parseOneInt(v['size'], 'the number of frames', 1, 6);
    const policy = v['policy'] as PagePolicy;
    const label = PAGE_POLICIES.find((p) => p.id === policy)!.label;
    const runs = [m, m + 1].map((size) => runPaging(refs, size, policy));
    let now = -1;
    let bars = 0; // how many memory sizes are counted
    const counts = SIZES.map((s) => countFaults(refs, s, policy));
    const faults = (k: number, upTo = now) =>
      runs[k].faults.slice(0, upTo + 1).filter(Boolean).length;
    const pages = (k: number) =>
      now < 0 ? Array.from({ length: m + k }, () => null) : runs[k].memory[now];
    const missing = () => pages(0).filter((p) => p !== null && !pages(1).includes(p));
    const memory = (k: number): ScenePanel => ({
      kind: 'cells',
      label: `${k ? 'large' : 'small'} memory – ${plural(m + k, 'frame')}`,
      cells: pages(k).map((p, i) => ({
        id: i,
        value: p ?? '',
        caption: `F${i + 1}`,
        state:
          p !== null && now >= 0 && now < refs.length && p === refs[now]
            ? runs[k].faults[now]
              ? 'new'
              : 'found'
            : k === 0 && missing().includes(p)
              ? 'removed'
              : 'default',
      })),
    });
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'faults, small', value: faults(0) },
        { label: 'faults, large', value: faults(1) },
      ],
      panels: [
        {
          kind: 'cells',
          label: 'page requests',
          size: 36,
          cells: refs.map((p, i) => ({
            id: i,
            value: p,
            caption: `${i + 1}`,
            state: i === now ? 'active' : i < now ? 'visited' : 'default',
          })),
        },
        memory(0),
        memory(1),
        ...(bars
          ? [
              {
                kind: 'bars' as const,
                label: 'page faults per number of frames',
                height: 150,
                max: refs.length,
                bars: SIZES.slice(0, bars).map((s, i) => ({
                  id: s,
                  value: counts[i],
                  caption: `${s}`,
                  state:
                    i > 0 && counts[i] > counts[i - 1] ? ('swap' as const) : ('default' as const),
                })),
              },
            ]
          : []),
      ],
    }));
    const vars = () => ({ 'faults small': faults(0), 'faults large': faults(1) });
    t.snap(
      `Goal: find out whether more memory always means fewer page faults. The same ${plural(refs.length, 'request')} go to a memory with ${m} and one with ${m + 1} frames, both with ${label}.`,
      -1,
      vars(),
    );
    let first = -1;
    refs.forEach((page, i) => {
      now = i;
      const [a, b] = runs.map((r) => (r.faults[i] ? 'a fault' : 'a hit'));
      const gone = missing();
      if (gone.length && first < 0) first = i;
      const strange = runs[1].faults[i] && !runs[0].faults[i];
      t.snap(
        `Page ${page}: ${a} in the small memory, ${b} in the large one.${
          strange ? ' Here the larger memory is worse!' : ''
        }${
          gone.length
            ? ` The small memory holds ${gone.join(' and ')}, which the large one has already thrown out.`
            : ' Everything in the small memory is also in the large one.'
        }`,
        gone.length ? 3 : 2,
        vars(),
      );
    });
    SIZES.forEach((s, i) => {
      bars = s;
      const more = i > 0 && counts[i] > counts[i - 1];
      t.snap(
        `With ${plural(s, 'frame')} there are ${plural(counts[i], 'fault')}.${more ? ` That is more than the ${counts[i - 1]} with one frame less!` : ''}`,
        4,
        { frames: s, faults: counts[i] },
      );
    });
    const anomaly = SIZES.filter((_, i) => i > 0 && counts[i] > counts[i - 1]);
    const [small, large] = [faults(0), faults(1)];
    return t.finish(
      `${small} faults with ${m} frames and ${large} with ${m + 1}. ${
        anomaly.length
          ? `Belady's anomaly: going to ${anomaly.join(' and to ')} frames makes it worse.`
          : 'No anomaly with this input.'
      } ${
        policy === 'lru' || policy === 'optimal'
          ? `With ${label} it can never happen, because the large memory always contains everything that is in the small one.`
          : `${label} can show it, because the large memory may have thrown out a page that the small one still has${first >= 0 ? `, as at request ${first + 1}` : ''}.`
      }`,
      4,
      { small, large, anomaly: anomaly.length > 0 },
    );
  },
};
