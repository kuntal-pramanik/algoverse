import { FieldValues, Scenario, defaultsOf } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { seededRandom } from '../../../shared/random/seeded-random';
import {
  DECISION_TREE,
  PLAY_TENNIS,
  gainOf,
  impurity,
  parseDataset,
  predict,
  TreeNode,
} from './decision-tree';
import {
  CURVES,
  GRADIENT_DESCENT,
  bestLine,
  descend,
  mse,
  mseGrad,
  parseLinePoints,
} from './gradient-descent';
import { K_MEANS, inertiaOf, kMeans, nearest, parsePoints } from './k-means';
import { GATES, INPUTS, NEURAL_NETWORK, targetOf, trainNet } from './neural-network';

/** Vars of the summary frame of a run on the defaults plus `values`. */
function summary(s: Scenario, values: FieldValues = {}): Readonly<Record<string, unknown>> {
  if (s.kind !== 'algorithm') throw new Error('algorithm expected');
  return s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars ?? {};
}

describe('machine learning scenarios', () => {
  describe('k-means', () => {
    const pts = parsePoints(defaultsOf(K_MEANS)['points']);

    it('ends at a fixed point with an inertia that never grows', () => {
      for (const init of ['random', 'plusplus', 'first'])
        for (let seed = 1; seed <= 30; seed++) {
          const r = kMeans(pts, 3, init, seed);
          expect(r.stable).toBe(true);
          for (let i = 1; i < r.inertia.length; i++)
            expect(r.inertia[i]).toBeLessThanOrEqual(r.inertia[i - 1] + 1e-9);
          // fixed point: every point is nearest to its own centre, every centre is its points' mean
          pts.forEach((p, i) => expect(nearest(p, r.centres)).toBe(r.cluster[i]));
          r.centres.forEach((c, j) => {
            const mine = pts.filter((_, i) => r.cluster[i] === j);
            if (!mine.length) return;
            expect(c.x).toBeCloseTo(mine.reduce((s, p) => s + p.x, 0) / mine.length, 9);
            expect(c.y).toBeCloseTo(mine.reduce((s, p) => s + p.y, 0) / mine.length, 9);
          });
          expect(inertiaOf(pts, r.centres, r.cluster)).toBeCloseTo(r.inertia.at(-1)!, 6);
        }
    });

    it('finds the three groups from a good start, and a worse split from a bad one', () => {
      const good = summary(K_MEANS);
      expect(good['stable']).toBe(true);
      expect(good['rounds']).toBe(3);
      expect(good['inertia']).toBe('1082.4');
      expect(summary(K_MEANS, { init: 'plusplus', seed: '4' })['inertia']).toBe('1082.4');
      expect(Number(summary(K_MEANS, { init: 'first' })['inertia'])).toBeGreaterThan(5000);
    });

    it('rejects a k larger than the number of different points', () => {
      expect(() => K_MEANS.run({ ...defaultsOf(K_MEANS), points: '1,1 1,1 5,5', k: '3' })).toThrow(
        InputError,
      );
    });
  });

  describe('gradient descent', () => {
    it('rolls into the bottom of the bowl and of either valley', () => {
      const v = summary(GRADIENT_DESCENT);
      expect(Number(v['x'])).toBeCloseTo(2, 1);
      expect(v['diverged']).toBe(false);
      const valley = CURVES[1];
      const left = descend(
        [-3],
        (p) => valley.f(p[0]),
        (p) => [valley.df(p[0])],
        0.1,
        200,
        false,
      );
      const right = descend(
        [3],
        (p) => valley.f(p[0]),
        (p) => [valley.df(p[0])],
        0.1,
        200,
        false,
      );
      expect(left.path.at(-1)![0]).toBeCloseTo(valley.minima[0], 3);
      expect(right.path.at(-1)![0]).toBeCloseTo(valley.minima[1], 3);
      for (const m of valley.minima) expect(valley.df(m)).toBeCloseTo(0, 3);
    });

    it('diverges when the learning rate is too big', () => {
      expect(summary(GRADIENT_DESCENT, { rate: '1.2', steps: '40' })['diverged']).toBe(true);
      const v = GRADIENT_DESCENT.run({
        ...defaultsOf(GRADIENT_DESCENT),
        rate: '1.05',
        steps: '15',
      });
      expect(v.at(-1)!.note).toMatch(/diverging/);
    });

    it('fits the least-squares line, faster with momentum', () => {
      const pts = parseLinePoints('0,1 1,3 2,4 3,6 4,7');
      expect(bestLine(pts).map((x) => x.toFixed(3))).toEqual(['1.500', '1.200']);
      const plain = descend([0, 0], mse(pts), mseGrad(pts), 0.02, 60, false);
      const fast = descend([0, 0], mse(pts), mseGrad(pts), 0.02, 60, true);
      const best = mse(pts)(bestLine(pts));
      expect(fast.loss.at(-1)! - best).toBeLessThan(plain.loss.at(-1)! - best);
      const v = summary(GRADIENT_DESCENT, { mode: 'line', steps: '60' });
      expect(Number(v['w'])).toBeCloseTo(1.5, 1);
      expect(Number(v['b'])).toBeCloseTo(1.2, 0);
    });
  });

  describe('perceptron and network', () => {
    it('the perceptron learns AND and OR but never XOR', () => {
      for (const gate of ['and', 'or'])
        for (const seed of ['1', '7', '42']) {
          const v = summary(NEURAL_NETWORK, { gate, seed });
          expect(v['learnt'], gate).toBe(true);
          expect(v['correct']).toBe(4);
        }
      for (const seed of ['1', '7', '42']) {
        const v = summary(NEURAL_NETWORK, { gate: 'xor', seed });
        expect(v['learnt']).toBe(false);
        expect(v['correct']).toBeLessThan(4);
      }
    });

    it('the 2-2-1 network learns XOR with backpropagation', () => {
      const v = summary(NEURAL_NETWORK, { model: 'network', gate: 'xor' });
      expect(v['right']).toBe(4);
      expect(Number(v['loss'])).toBeLessThan(0.01);
      const outs = trainNet('xor', 1, 0.5, 2000);
      INPUTS.forEach((_, i) => expect(Math.round(outs[i])).toBe(targetOf('xor', i)));
      // the targets follow the training order (0,1), (1,0), (0,0), (1,1)
      expect(INPUTS.map((_, i) => targetOf('xor', i))).toEqual([1, 1, 0, 0]);
      expect(GATES['and'][3]).toBe(1);
    });

    it('an unlucky start can get stuck', () => {
      const v = summary(NEURAL_NETWORK, { model: 'network', gate: 'xor', seed: '2' });
      expect(v['right']).toBeLessThan(4);
    });
  });

  describe('decision tree', () => {
    const data = parseDataset(PLAY_TENNIS);

    it('measures impurity like the hand calculation', () => {
      expect(impurity(data.rows, 'gini')).toBeCloseTo(1 - (81 + 25) / 196, 9);
      expect(impurity(data.rows, 'entropy')).toBeCloseTo(0.9403, 4);
      // outlook: sunny 2 yes 3 no, overcast 4 yes, rain 3 yes 2 no
      expect(gainOf(data.rows, 0, 'gini').after).toBeCloseTo((5 * 0.48 + 0 + 5 * 0.48) / 14, 9);
      expect(gainOf(data.rows, 0, 'entropy').gain).toBeCloseTo(0.2467, 4);
    });

    it('asks about the outlook first and fits the training rows', () => {
      for (const criterion of ['gini', 'entropy']) {
        const frames = DECISION_TREE.run({ ...defaultsOf(DECISION_TREE), criterion });
        const best = frames.find((f) => f.note.startsWith('Best question'))!;
        expect(best.vars!['question']).toBe('outlook');
        const v = frames.at(-1)!.vars!;
        expect(v['accuracy']).toBe('14/14');
        expect(v['questions']).toBe(3);
        expect(v['leaves']).toBe(5);
      }
      expect(summary(DECISION_TREE, { depth: '1' })['accuracy']).toBe('10/14');
    });

    it('predicts by following the answers', () => {
      const leaf = (id: string, l: string): TreeNode => ({ id, rows: [], leaf: l, children: [] });
      const root: TreeNode = {
        id: 'r',
        rows: data.rows,
        attr: 0,
        children: [
          { value: 'sunny', node: leaf('a', 'no') },
          { value: 'rain', node: leaf('b', 'yes') },
        ],
      };
      expect(predict(root, ['sunny', 'x', 'y', '?'], data.classes)).toBe('no');
      expect(predict(root, ['rain', 'x', 'y', '?'], data.classes)).toBe('yes');
      // an unseen answer falls back to the majority of the node
      expect(predict(root, ['fog', 'x', 'y', '?'], data.classes)).toBe('yes');
    });

    it('explains broken tables', () => {
      expect(() => parseDataset('a,b; x,y')).toThrow(/at least 4/);
      expect(() => parseDataset('a,b; x,y; x; x,y; x,y')).toThrow(/Row 2/);
    });
  });

  it('accept many random inputs', () => {
    for (const s of [K_MEANS, GRADIENT_DESCENT, NEURAL_NETWORK, DECISION_TREE])
      for (let seed = 1; seed <= 15; seed++) {
        const base = defaultsOf(s);
        for (const f of s.fields.filter((x) => x.options))
          for (const o of f.options!) {
            const v = { ...base, ...s.random(seededRandom(seed * 31), base), [f.id]: o.id };
            const frames = s.run(v);
            expect(frames[0].note).toMatch(/^Goal/);
            for (const fr of frames) expect(fr.note).not.toMatch(/undefined|NaN|\[object/);
          }
      }
  });
});
