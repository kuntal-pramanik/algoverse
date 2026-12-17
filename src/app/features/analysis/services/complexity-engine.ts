import { Injectable } from '@angular/core';
import { AlgorithmInfo, Frame, VarValue } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import {
  EXPECTED,
  GrowthClass,
  LAB_LABELS,
  LAB_STATES,
  LabAlgorithmId,
  LabConfig,
  LabMetric,
  LabSeries,
  LabShape,
  LabState,
  METRIC_LABELS,
  Measurement,
  SHAPE_LABELS,
} from '../models/complexity-lab';

interface Counter {
  comparisons: number;
  writes: number;
}

/** Candidate growth functions used to fit measured counts. */
const GROWTH: readonly [GrowthClass, (n: number) => number][] = [
  ['1', () => 1],
  ['log n', (n) => Math.log2(n)],
  ['√n', (n) => Math.sqrt(n)],
  ['n', (n) => n],
  ['n log n', (n) => n * Math.log2(n)],
  ['n²', (n) => n * n],
];

/** Number of random trials averaged for shapes that depend on the seed. */
const TRIALS = 3;

const fmt = (v: number): string => Math.round(v).toLocaleString('en-US');

/**
 * Complexity lab engine. Instead of animating one run, it *measures* lightweight,
 * operation-counting versions of classic algorithms on growing inputs and returns one
 * frame per input size, so the growth chart builds up step by step.
 */
@Injectable({ providedIn: 'root' })
export class ComplexityEngine {
  readonly info: AlgorithmInfo = {
    id: 'complexity-lab',
    name: 'Complexity experiment',
    pseudocode: [
      'for each n in sizes',
      '  data ← make an input of size n',
      '  for each algorithm A',
      '    ops ← operations A performs on a copy of data',
      '    plot the point (n, ops)',
      '  growth ← ops(n) ÷ ops(previous n)',
      'fit: pick f(n) so that ops ÷ f(n) stays flat',
    ],
  };

  /** Sizes doubling from 16 up to `max` (inclusive when it is a power of two). */
  sizesUpTo(max: number): number[] {
    const sizes: number[] = [];
    for (let n = 16; n <= max; n *= 2) sizes.push(n);
    return sizes;
  }

  /** Deterministic input of size `n` for a sorting shape. */
  generate(shape: LabShape, n: number, seed: number): number[] {
    const rand = seededRandom(seed);
    const values = Array.from({ length: n }, () => randomInt(rand, 0, n * 4));
    if (shape === 'random') return values;
    values.sort((a, b) => a - b);
    if (shape === 'reversed') return values.reverse();
    if (shape === 'nearly') {
      // swap a few neighbouring pairs: every value stays within one place of home
      for (let k = 0; k < Math.max(1, Math.floor(n / 10)); k++) {
        const i = randomInt(rand, 0, n - 2);
        [values[i], values[i + 1]] = [values[i + 1], values[i]];
      }
    }
    return values;
  }

  /** Average operation counts of one algorithm on inputs of size `n`. */
  measure(id: LabAlgorithmId, shape: LabShape, n: number, seed: number): Measurement {
    if (id === 'linear' || id === 'jump' || id === 'binary')
      return this.measureSearch(id, shape, n);
    const trials = shape === 'random' || shape === 'nearly' ? TRIALS : 1;
    const total: Counter = { comparisons: 0, writes: 0 };
    for (let t = 0; t < trials; t++) {
      const c = this.countSort(id, this.generate(shape, n, seed + t * 7919));
      total.comparisons += c.comparisons;
      total.writes += c.writes;
    }
    return { n, comparisons: total.comparisons / trials, writes: total.writes / trials };
  }

  /** Counts for one sort on a copy of `input` (the input is not modified). */
  countSort(id: LabAlgorithmId, input: readonly number[]): Counter {
    const a = [...input];
    const c: Counter = { comparisons: 0, writes: 0 };
    switch (id) {
      case 'bubble':
        this.bubble(a, c);
        break;
      case 'insertion':
        this.insertion(a, c);
        break;
      case 'selection':
        this.selection(a, c);
        break;
      case 'merge':
        this.mergeSort(a, 0, a.length - 1, c);
        break;
      case 'quick':
        this.quick(a, c);
        break;
      case 'heap':
        this.heap(a, c);
        break;
      default:
        throw new Error(`${id} is not a sorting algorithm`);
    }
    return c;
  }

  /** Probes (element comparisons) a search needs on the sorted list 0, 2, 4, … */
  countSearch(id: LabAlgorithmId, n: number, target: number): number {
    const at = (i: number): number => i * 2;
    let probes = 0;
    if (id === 'linear') {
      for (let i = 0; i < n; i++) {
        probes++;
        if (at(i) === target) break;
      }
    } else if (id === 'binary') {
      let lo = 0;
      let hi = n - 1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        probes++;
        if (at(mid) === target) break;
        if (at(mid) < target) lo = mid + 1;
        else hi = mid - 1;
      }
    } else if (id === 'jump') {
      const step = Math.max(1, Math.floor(Math.sqrt(n)));
      let prev = 0;
      let end = Math.min(step, n);
      for (;;) {
        probes++;
        if (at(end - 1) >= target) break;
        prev = end;
        if (prev >= n) return probes;
        end = Math.min(end + step, n);
      }
      for (let i = prev; i < end; i++) {
        probes++;
        if (at(i) >= target) break;
      }
    } else {
      throw new Error(`${id} is not a searching algorithm`);
    }
    return probes;
  }

  /** Picks the growth class whose ratio `ops ÷ f(n)` stays flattest (needs ≥ 3 points). */
  fit(points: readonly { readonly n: number; readonly ops: number }[]): GrowthClass | undefined {
    const pts = points.filter((p) => p.ops > 0 && p.n > 1);
    if (pts.length < 3) return undefined;
    if (pts.every((p) => Math.abs(p.ops - pts[0].ops) < 1e-9)) return '1';
    let best: GrowthClass | undefined;
    let bestSlope = Infinity;
    for (const [cls, f] of GROWTH) {
      const xs = pts.map((p) => Math.log(p.n));
      const ys = pts.map((p) => Math.log(p.ops / f(p.n)));
      const slope = Math.abs(leastSquaresSlope(xs, ys));
      if (slope < bestSlope) {
        bestSlope = slope;
        best = cls;
      }
    }
    return best;
  }

  /** Runs the whole experiment and returns one frame per measured size. */
  run(config: LabConfig): Frame<LabState>[] {
    const { algorithms, shape, sizes, metric } = config;
    const value = (m: Measurement): number => pick(m, metric);
    const measured = new Map<LabAlgorithmId, Measurement[]>(
      algorithms.map((id) => [id, sizes.map((n) => this.measure(id, shape, n, config.seed))]),
    );
    const names = algorithms.map((id) => LAB_LABELS[id]).join(', ');
    const metricName = METRIC_LABELS[metric].toLowerCase();
    const expectedOf = (id: LabAlgorithmId): GrowthClass | undefined =>
      metric === 'comparisons' ? EXPECTED[id][shape] : undefined;

    const seriesUpTo = (count: number, withFit: boolean): LabSeries[] =>
      algorithms.map((id) => {
        const points = measured
          .get(id)!
          .slice(0, count)
          .map((m) => ({ n: m.n, ops: value(m) }));
        return {
          id,
          label: LAB_LABELS[id],
          state: LAB_STATES[id],
          points,
          fit: withFit ? this.fit(points) : undefined,
          expected: expectedOf(id),
        };
      });

    const frames: Frame<LabState>[] = [];
    frames.push({
      state: { sizes, series: seriesUpTo(0, false), metric },
      line: -1,
      note: `Goal: see how the work grows with the input size. We run ${names} on ${SHAPE_LABELS[shape].toLowerCase()} inputs of n = ${sizes[0]} up to ${fmt(sizes[sizes.length - 1])} and count the ${metricName}. Rule of thumb: when n doubles, an O(n) algorithm does about twice the work, an O(n²) one about four times.`,
      vars: { sizes: sizes.length, algorithms: algorithms.length },
    });

    sizes.forEach((n, i) => {
      const vars: Record<string, VarValue> = { n };
      const parts: string[] = [];
      const growth: string[] = [];
      for (const id of algorithms) {
        const now = value(measured.get(id)![i]);
        vars[LAB_LABELS[id]] = Math.round(now);
        parts.push(`${LAB_LABELS[id]} ${fmt(now)}`);
        if (i > 0) {
          const before = value(measured.get(id)![i - 1]);
          if (before > 0) {
            const ratio = now / before;
            vars[`×${LAB_LABELS[id]}`] = Number(ratio.toFixed(2));
            growth.push(
              `${LAB_LABELS[id]} ×${ratio.toFixed(1)} (${describe(ratio, n / sizes[i - 1])})`,
            );
          }
        }
      }
      if (i > 0) vars['n ratio'] = Number((n / sizes[i - 1]).toFixed(2));
      const note =
        i === 0
          ? `n = ${fmt(n)}: first measurement – ${parts.join(' · ')} ${metricName}. Nothing to compare with yet, so the next size will tell us more.`
          : `n = ${fmt(n)} (×${(n / sizes[i - 1]).toFixed(1)} the previous size): ${parts.join(' · ')}. Growth since n = ${fmt(sizes[i - 1])}: ${growth.length ? growth.join(', ') : 'no operations counted'}.`;
      frames.push({
        state: { sizes, series: seriesUpTo(i + 1, i >= 2), currentN: n, metric },
        line: i === 0 ? 4 : 5,
        note,
        vars,
      });
    });

    const final = seriesUpTo(sizes.length, true);
    const last = sizes[sizes.length - 1];
    const verdicts = final.map((s) => {
      const theory = expectedOf(s.id);
      const fitText = s.fit ? `O(${s.fit})` : 'not enough data';
      return theory && s.fit && theory !== s.fit
        ? `${s.label} ≈ ${fitText} (theory says O(${theory}) – small sizes can blur the difference)`
        : `${s.label} ≈ ${fitText}`;
    });
    const counts = final.map((s) => s.points[s.points.length - 1]?.ops ?? 0);
    const hi = Math.max(...counts);
    const lo = Math.min(...counts.filter((c) => c > 0));
    const spread =
      final.length > 1 && lo > 0 && hi / lo >= 1.5
        ? ` At n = ${fmt(last)} the busiest algorithm did ${fmt(hi / lo)}× the work of the lightest.`
        : '';
    frames.push({
      state: { sizes, series: final, currentN: undefined, metric },
      line: 6,
      note: `Done. Measured growth: ${verdicts.join(' · ')}.${spread}`,
      vars: Object.fromEntries(final.map((s) => [s.label, s.fit ? `O(${s.fit})` : '–'])),
    });
    return frames;
  }

  // ── searching ─────────────────────────────────────────────

  private measureSearch(id: LabAlgorithmId, shape: LabShape, n: number): Measurement {
    if (shape === 'miss') return { n, comparisons: this.countSearch(id, n, n * 2 + 1), writes: 0 };
    // average over targets spread evenly across the list
    const count = Math.min(n, 33);
    let sum = 0;
    for (let k = 0; k < count; k++) {
      const index = count === 1 ? 0 : Math.round((k * (n - 1)) / (count - 1));
      sum += this.countSearch(id, n, index * 2);
    }
    return { n, comparisons: sum / count, writes: 0 };
  }

  // ── counting sorts ────────────────────────────────────────

  private bubble(a: number[], c: Counter): void {
    for (let end = a.length - 1; end > 0; end--) {
      let swapped = false;
      for (let j = 0; j < end; j++) {
        c.comparisons++;
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
          c.writes += 2;
          swapped = true;
        }
      }
      if (!swapped) return;
    }
  }

  private insertion(a: number[], c: Counter): void {
    for (let i = 1; i < a.length; i++) {
      const key = a[i];
      let j = i - 1;
      while (j >= 0) {
        c.comparisons++;
        if (a[j] <= key) break;
        a[j + 1] = a[j];
        c.writes++;
        j--;
      }
      if (j + 1 !== i) {
        a[j + 1] = key;
        c.writes++;
      }
    }
  }

  private selection(a: number[], c: Counter): void {
    for (let i = 0; i < a.length - 1; i++) {
      let min = i;
      for (let j = i + 1; j < a.length; j++) {
        c.comparisons++;
        if (a[j] < a[min]) min = j;
      }
      if (min !== i) {
        [a[i], a[min]] = [a[min], a[i]];
        c.writes += 2;
      }
    }
  }

  private mergeSort(a: number[], lo: number, hi: number, c: Counter): void {
    if (lo >= hi) return;
    const mid = Math.floor((lo + hi) / 2);
    this.mergeSort(a, lo, mid, c);
    this.mergeSort(a, mid + 1, hi, c);
    const left = a.slice(lo, mid + 1);
    const right = a.slice(mid + 1, hi + 1);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
      c.comparisons++;
      a[k++] = left[i] <= right[j] ? left[i++] : right[j++];
      c.writes++;
    }
    while (i < left.length) {
      a[k++] = left[i++];
      c.writes++;
    }
    while (j < right.length) {
      a[k++] = right[j++];
      c.writes++;
    }
  }

  /** Lomuto quick sort (pivot = last element, as in the Quick Sort visualizer), iterative. */
  private quick(a: number[], c: Counter): void {
    const stack: [number, number][] = [[0, a.length - 1]];
    while (stack.length) {
      const [lo, hi] = stack.pop()!;
      if (lo >= hi) continue;
      const pivot = a[hi];
      let i = lo - 1;
      for (let j = lo; j < hi; j++) {
        c.comparisons++;
        if (a[j] < pivot) {
          i++;
          if (i !== j) {
            [a[i], a[j]] = [a[j], a[i]];
            c.writes += 2;
          }
        }
      }
      if (i + 1 !== hi) {
        [a[i + 1], a[hi]] = [a[hi], a[i + 1]];
        c.writes += 2;
      }
      stack.push([lo, i], [i + 2, hi]);
    }
  }

  private heap(a: number[], c: Counter): void {
    const n = a.length;
    const sift = (start: number, size: number): void => {
      let root = start;
      while (2 * root + 1 < size) {
        let child = 2 * root + 1;
        if (child + 1 < size) {
          c.comparisons++;
          if (a[child + 1] > a[child]) child++;
        }
        c.comparisons++;
        if (a[root] >= a[child]) return;
        [a[root], a[child]] = [a[child], a[root]];
        c.writes += 2;
        root = child;
      }
    };
    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) sift(i, n);
    for (let end = n - 1; end > 0; end--) {
      [a[0], a[end]] = [a[end], a[0]];
      c.writes += 2;
      sift(0, end);
    }
  }
}

function pick(m: Measurement, metric: LabMetric): number {
  if (metric === 'comparisons') return m.comparisons;
  if (metric === 'writes') return m.writes;
  return m.comparisons + m.writes;
}

function leastSquaresSlope(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/** Plain-words reading of one growth step: count ratio vs. size ratio. */
function describe(countRatio: number, sizeRatio: number): string {
  const k = Math.log(countRatio) / Math.log(sizeRatio);
  if (k < 0.25) return 'barely grows – like log n';
  if (k < 0.75) return 'like √n';
  if (k < 1.08) return 'like n';
  if (k < 1.5) return 'like n log n';
  return 'like n²';
}
