import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

const MAX_VALUES = 32;

const CODE = [
  'Phase 1 – make runs: repeat until the input is used up',
  '  read the next M records into memory',
  '  sort them in memory and write them to disk as one sorted run',
  'Phase 2 – merge: while more than one run is left (one pass each time)',
  '  take the next k runs; put the first record of each into a min-heap',
  '  pop the smallest record and append it to the output run',
  '  refill the heap from the run that record came from (if it has more)',
  '  when the heap is empty, the output run is finished',
  'every pass reads and writes every record once',
];

export interface ExternalSortCount {
  /** Runs after phase 1. */
  readonly runs: number;
  /** Merge passes after phase 1. */
  readonly mergePasses: number;
}

/** Number of runs and merge passes for n records, memory M and fan-in k. */
export function externalSortCount(n: number, memory: number, k: number): ExternalSortCount {
  let runs = Math.ceil(n / memory);
  const first = runs;
  let mergePasses = 0;
  while (runs > 1) {
    runs = Math.ceil(runs / k);
    mergePasses++;
  }
  return { runs: first, mergePasses };
}

interface HeapItem {
  readonly value: number;
  readonly run: number;
}

const less = (a: HeapItem, b: HeapItem) =>
  a.value < b.value || (a.value === b.value && a.run < b.run);

function heapPush(heap: HeapItem[], item: HeapItem): void {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (!less(heap[i], heap[p])) break;
    [heap[i], heap[p]] = [heap[p], heap[i]];
    i = p;
  }
}

function heapPop(heap: HeapItem[]): HeapItem {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < heap.length && less(heap[l], heap[m])) m = l;
      if (r < heap.length && less(heap[r], heap[m])) m = r;
      if (m === i) break;
      [heap[i], heap[m]] = [heap[m], heap[i]];
      i = m;
    }
  }
  return top;
}

export const EXTERNAL_MERGE_SORT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'external-merge-sort',
  legend: [
    { state: 'active', label: 'In memory now' },
    { state: 'compare', label: 'Next record of a run (in the heap)' },
    { state: 'found', label: 'Smallest – written out next' },
    { state: 'muted', label: 'Already read' },
    { state: 'sorted', label: 'Written to the output run' },
  ],
  fields: [
    {
      id: 'values',
      label: 'Records on disk (numbers)',
      kind: 'text',
      default: '41 7 93 22 58 15 80 3 66 29 71 12 50 88 34 9 62 18 77 45',
    },
    {
      id: 'memory',
      label: 'Memory M (records that fit at once)',
      kind: 'number',
      default: '4',
      min: 2,
      max: 8,
    },
    {
      id: 'k',
      label: 'Fan-in k (runs merged at once)',
      kind: 'number',
      default: '3',
      min: 2,
      max: 6,
    },
  ],
  examples: [
    { label: 'Two-way merge: more passes', values: { k: '2' } },
    { label: 'Wide merge: a single merge pass', values: { memory: '6', k: '6' } },
    {
      label: 'Everything fits: no merge needed',
      values: { values: '8 3 6 1 7 2', memory: '8', k: '2' },
    },
  ],
  help: 'Imagine the numbers are billions of records on a disk and memory holds only M of them. Phase 1 sorts memory-sized pieces into runs; phase 2 merges k runs at a time while reading each run front to back, so memory never holds more than one record per run.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 6, 24);
    const memory = randomInt(rand, 2, 6);
    return {
      ...v,
      values: Array.from({ length: n }, () => randomInt(rand, 0, 99)).join(' '),
      memory: String(memory),
      k: String(randomInt(rand, 2, Math.min(memory, 5))),
    };
  },
  run: (v) => {
    const input = parseInts(v['values'], {
      what: 'records',
      minCount: 2,
      maxCount: MAX_VALUES,
      lo: 0,
      hi: 999,
    });
    const M = parseOneInt(v['memory'], 'the memory size M', 2, 8);
    const k = parseOneInt(v['k'], 'the fan-in k', 2, 6);
    if (k > M)
      throw new InputError(
        `The fan-in k = ${k} is larger than the memory M = ${M}: the merge keeps one record of every run in memory, so k can be at most M.`,
      );
    const n = input.length;
    const { runs: firstRuns, mergePasses } = externalSortCount(n, M, k);

    let runs: number[][] = [];
    let memory: number[] = [];
    let memoryMarks: Record<number, VisualState> = {};
    let memoryCaps: string[] = [];
    let heap: HeapItem[] = [];
    let readAt: number[] = []; // per run: how many records were taken into the heap
    let group: number[] = []; // run indexes being merged
    let output: number[] = [];
    let newRuns: number[][] = [];
    let readInput = 0;
    let pass = 0;
    let reads = 0;
    let writes = 0;
    let phase = 'runs';

    const t = new SceneTracer(() => {
      const width = Math.max(1, ...runs.map((r) => r.length));
      const panels = [];
      if (phase === 'runs')
        panels.push(
          cellsPanel(
            'input on disk',
            input,
            Object.fromEntries(
              input.map((_, i) => [
                i,
                i < readInput - memory.length
                  ? 'muted'
                  : i < readInput
                    ? 'active'
                    : ('default' as VisualState),
              ]),
            ),
          ),
        );
      if (runs.length)
        panels.push(
          matrixPanel(
            phase === 'runs' ? 'sorted runs on disk' : `runs on disk before pass ${pass}`,
            runs.map((r) => [...r, ...new Array<string>(width - r.length).fill('')]),
            (r, c) => {
              if (c >= runs[r].length) return 'muted';
              if (!group.includes(r)) return phase === 'runs' ? 'sorted' : undefined;
              if (c < readAt[r] - 1) return 'muted';
              if (c === readAt[r] - 1)
                return heap.some((h) => h.run === r && h.value === runs[r][c])
                  ? 'compare'
                  : 'muted';
              return undefined;
            },
            { rows: runs.map((_, r) => `run ${r + 1}`) },
          ),
        );
      panels.push(
        memory.length || heap.length
          ? cellsPanel(
              phase === 'runs'
                ? `memory (${M} records)`
                : `memory: min-heap of run heads (${heap.length} / ${k})`,
              phase === 'runs' ? memory : heap.map((h) => h.value),
              phase === 'runs'
                ? memoryMarks
                : Object.fromEntries(heap.map((_, i) => [i, i === 0 ? 'found' : 'compare'])),
              [],
              phase === 'runs' ? memoryCaps : heap.map((h) => `run ${h.run + 1}`),
            )
          : cellsPanel(`memory (${M} records)`, ['–']),
      );
      if (phase !== 'runs')
        panels.push(
          cellsPanel(
            'output run being written',
            output.length ? output : ['–'],
            output.length ? Object.fromEntries(output.map((_, i) => [i, 'sorted'])) : {},
          ),
        );
      if (newRuns.length)
        panels.push(
          matrixPanel(
            'finished runs of this pass',
            newRuns.map((r) => r.map(String)),
            () => 'sorted',
            { rows: newRuns.map((_, r) => `new ${r + 1}`) },
          ),
        );
      return {
        chips: [
          { label: 'pass', value: pass + 1 },
          { label: 'runs', value: runs.length },
          { label: 'records read', value: reads },
          { label: 'records written', value: writes },
        ],
        panels,
      };
    });

    t.snap(
      `Goal: sort ${n} records when memory holds only M = ${M} of them – the situation of a database sorting a table far bigger than its RAM. Phase 1 cuts the input into ⌈${n} / ${M}⌉ = ${firstRuns} sorted ${firstRuns === 1 ? 'run' : 'runs'}; phase 2 merges k = ${k} runs at a time. Disks are slow, so what counts is how many times every record is read and written: here ${1 + mergePasses} ${1 + mergePasses === 1 ? 'pass' : 'passes'}.`,
      0,
      { n, M, k, runs: firstRuns },
    );

    // Phase 1
    while (readInput < n) {
      memory = input.slice(readInput, readInput + M);
      readInput += memory.length;
      reads += memory.length;
      memoryMarks = Object.fromEntries(memory.map((_, i) => [i, 'active']));
      memoryCaps = memory.map((_, i) => `#${readInput - memory.length + i + 1}`);
      t.snap(
        `Read the next ${plural(memory.length, 'record')} into memory: ${memory.join(', ')}. Memory is now ${memory.length === M ? 'full' : `holding the last ${memory.length}`}.`,
        1,
        { reads },
      );
      memory = [...memory].sort((a, b) => a - b);
      memoryMarks = Object.fromEntries(memory.map((_, i) => [i, 'sorted']));
      memoryCaps = [];
      runs = [...runs, memory];
      writes += memory.length;
      t.snap(
        `Sort them in memory (any fast sort will do): ${memory.join(', ')}. Write them back to disk as run ${runs.length}. ${readInput < n ? `${n - readInput} records still unread.` : 'The whole input is now split into sorted runs.'}`,
        2,
        { run: runs.length, writes },
      );
    }
    memory = [];
    t.snap(
      `Phase 1 is done after one pass: ${reads} reads and ${writes} writes gave ${plural(runs.length, 'sorted run')} of up to ${M} records. ${runs.length === 1 ? 'One run is already the whole sorted file – no merge is needed.' : `Now merge them, ${k} at a time.`}`,
      3,
      { runs: runs.length },
    );

    // Phase 2
    phase = 'merge';
    while (runs.length > 1) {
      pass++;
      newRuns = [];
      for (let g = 0; g < runs.length; g += k) {
        group = Array.from({ length: Math.min(k, runs.length - g) }, (_, i) => g + i);
        readAt = runs.map(() => 0);
        heap = [];
        output = [];
        for (const r of group) {
          heapPush(heap, { value: runs[r][0], run: r });
          readAt[r] = 1;
          reads++;
        }
        t.snap(
          `Pass ${pass + 1}: merge ${group.length === 1 ? `run ${group[0] + 1} (alone, it is just copied)` : `runs ${group.map((r) => r + 1).join(', ')}`}. Read the first record of each into a min-heap: ${heap.map((h) => `${h.value} (run ${h.run + 1})`).join(', ')}. The smallest record of all these runs must be one of these heads.`,
          4,
          { pass: pass + 1, heap: heap.length },
        );
        while (heap.length) {
          const top = heapPop(heap);
          output.push(top.value);
          writes++;
          const r = top.run;
          let refill: string;
          let refilled = false;
          if (readAt[r] < runs[r].length) {
            const next = runs[r][readAt[r]];
            readAt[r]++;
            reads++;
            heapPush(heap, { value: next, run: r });
            refilled = true;
            refill = ` Run ${r + 1} has more, so its next record ${next} enters the heap.`;
          } else refill = ` Run ${r + 1} is used up, so the heap shrinks to ${heap.length}.`;
          t.snap(
            `Pop the smallest head: ${top.value} from run ${r + 1}. Append it to the output run (${output.length} written).${refill}`,
            refilled ? 6 : 5,
            { popped: top.value, from: `run ${r + 1}`, written: output.length },
          );
        }
        newRuns = [...newRuns, output];
        output = [];
        t.snap(
          `The heap is empty: the merged run (${newRuns[newRuns.length - 1].length} records) is finished and saved as new run ${newRuns.length}.`,
          7,
          { newRuns: newRuns.length },
        );
      }
      runs = newRuns;
      newRuns = [];
      group = [];
      t.snap(
        `Pass ${pass + 1} is complete: every record was read once and written once. ${runs.length === 1 ? 'Only one run is left – it is the sorted file.' : `${plural(runs.length, 'run')} left, so another pass is needed.`}`,
        8,
        { pass: pass + 1, runs: runs.length, reads, writes },
      );
    }
    const sorted = runs[0];
    const passes = 1 + mergePasses;
    return t.finish(
      `Sorted: ${sorted.join(', ')}. ${plural(passes, 'pass', 'passes')} over the data (1 to make runs + ${mergePasses} merge ${mergePasses === 1 ? 'pass' : 'passes'} = 1 + ⌈log${k}(${firstRuns})⌉), ${reads} records read and ${writes} written – ${passes} × ${n} each. A bigger memory M makes fewer runs; a bigger fan-in k merges more runs per pass. Both cut passes, and every pass saved is a full trip over the disk.`,
      8,
      { sorted: sorted.join(' '), passes, reads, writes },
    );
  },
};
