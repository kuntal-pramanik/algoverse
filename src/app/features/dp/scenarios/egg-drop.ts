import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

export const EGG_DROP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'egg-drop',
  legend: [
    { state: 'active', label: 'Being computed' },
    { state: 'compare', label: 'Egg breaks' },
    { state: 'frontier', label: 'Egg survives' },
    { state: 'found', label: 'Answer' },
  ],
  fields: [
    { id: 'eggs', label: 'Eggs', kind: 'number', default: '2', min: 1, max: 4 },
    { id: 'floors', label: 'Floors', kind: 'number', default: '10', min: 1, max: 14 },
  ],
  code: () => [
    'one egg: T[1][f] ← f     ▸ must go floor by floor',
    'no floor: T[e][0] ← 0',
    'for e ← 2 to eggs, f ← 1 to floors',
    '  try every first floor x = 1 … f',
    '    worst ← max(T[e − 1][x − 1], T[e][f − x])',
    '  T[e][f] ← 1 + smallest worst',
    'answer ← T[eggs][floors]',
  ],
  random: (rand) => ({
    eggs: String(randomInt(rand, 2, 3)),
    floors: String(randomInt(rand, 5, 14)),
  }),
  run: (v) => {
    const eggs = parseOneInt(v['eggs'], 'the number of eggs', 1, 4);
    const floors = parseOneInt(v['floors'], 'the number of floors', 1, 14);
    const T: (number | '')[][] = Array.from({ length: eggs }, () =>
      new Array<number | ''>(floors + 1).fill(''),
    );
    const first: number[][] = T.map(() => new Array<number>(floors + 1).fill(1));
    let marks: Record<string, VisualState> = {};
    const t = new SceneTracer(() => ({
      panels: [
        matrixPanel(
          'T[e][f] – drops needed in the worst case',
          T.map((r) => [...r]),
          (e, f) => marks[`${e},${f}`],
          {
            rows: T.map((_, e) => plural(e + 1, 'egg')),
            cols: Array.from({ length: floors + 1 }, (_, f) => `${f}`),
            cellSize: 42,
          },
        ),
      ],
    }));
    t.snap(
      `Goal: find the highest floor from which an egg survives, with ${plural(eggs, 'egg')} and ${plural(floors, 'floor')}, using as few drops as possible even in the worst case. If an egg breaks, look below; if it survives, look above.`,
      -1,
      { eggs, floors },
    );
    for (let f = 0; f <= floors; f++) T[0][f] = f;
    for (let e = 0; e < eggs; e++) T[e][0] = 0;
    t.snap('With one egg we cannot take risks: go up floor by floor, f drops for f floors.', 0);
    for (let e = 1; e < eggs; e++)
      for (let f = 1; f <= floors; f++) {
        let best = Infinity;
        let at = 1;
        for (let x = 1; x <= f; x++) {
          const worst = Math.max(T[e - 1][x - 1] as number, T[e][f - x] as number);
          if (worst < best) {
            best = worst;
            at = x;
          }
        }
        const broken = T[e - 1][at - 1] as number;
        const whole = T[e][f - at] as number;
        T[e][f] = best + 1;
        first[e][f] = at;
        marks = {
          [`${e - 1},${at - 1}`]: 'compare',
          [`${e},${f - at}`]: 'frontier',
          [`${e},${f}`]: 'active',
        };
        t.snap(
          `${e + 1} eggs, ${plural(f, 'floor')}: the best first drop is floor ${at}. Breaks → ${broken} more below; survives → ${whole} more above. Worst case 1 + max(${broken}, ${whole}) = ${best + 1}.`,
          5,
          { eggs: e + 1, floors: f, 'first drop': at, drops: best + 1 },
        );
      }
    const answer = T[eggs - 1][floors] as number;
    marks = { [`${eggs - 1},${floors}`]: 'found' };
    return t.finish(
      `${plural(answer, 'drop')} always suffice; start at floor ${first[eggs - 1][floors]}. ${eggs === 1 ? 'A second egg would help a lot.' : `With one egg it would take up to ${floors}.`}`,
      6,
      { answer, 'first drop': first[eggs - 1][floors] },
    );
  },
};
