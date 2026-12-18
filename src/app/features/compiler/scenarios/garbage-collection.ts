import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Heap, heapGraph, parseHeap, reachable } from './heap';

const FREE = '·';

const cells = (
  label: string,
  values: readonly string[],
  state: (i: number) => VisualState | undefined,
  caption?: (i: number) => string | undefined,
  pointers: CellsPanel['pointers'] = [],
): CellsPanel => ({
  kind: 'cells',
  label,
  cells: values.map((value, i) => ({
    id: i,
    value,
    state: state(i) ?? 'default',
    caption: caption?.(i) ?? String(i),
    empty: value === FREE,
  })),
  pointers,
});

/** Mark and sweep: returns what survives and how many holes the free memory is cut into. */
export function markSweep(h: Heap): { live: Set<string>; freed: string[]; holes: number } {
  const live = reachable(h);
  const freed = h.objects.filter((n) => !live.has(n));
  let holes = 0;
  h.objects.forEach((n, i) => {
    if (!live.has(n) && (i === 0 || live.has(h.objects[i - 1]))) holes++;
  });
  return { live, freed, holes };
}

/** Cheney's copying collector: the to-space in copy order. */
export function cheney(h: Heap): string[] {
  const to: string[] = [];
  const copy = (n: string) => {
    if (!to.includes(n)) to.push(n);
  };
  h.roots.forEach(copy);
  // the list grows while it is scanned: for-of sees the new entries too
  for (const n of to) h.refs.get(n)!.forEach(copy);
  return to;
}

/** A minor collection: survivors of the young generation and the remembered set. */
export function minor(
  h: Heap,
  old: ReadonlySet<string>,
): { survivors: string[]; remembered: string[]; freed: string[] } {
  const remembered = h.objects.filter((n) => old.has(n) && h.refs.get(n)!.some((m) => !old.has(m)));
  const starts = [
    ...h.roots.filter((r) => !old.has(r)),
    ...remembered.flatMap((r) => h.refs.get(r)!.filter((m) => !old.has(m))),
  ];
  const seen = new Set<string>();
  const todo = [...starts];
  while (todo.length) {
    const n = todo.pop()!;
    if (seen.has(n) || old.has(n)) continue;
    seen.add(n);
    todo.push(...h.refs.get(n)!);
  }
  const young = h.objects.filter((n) => !old.has(n));
  return {
    survivors: young.filter((n) => seen.has(n)),
    remembered,
    freed: young.filter((n) => !seen.has(n)),
  };
}

export const GARBAGE_COLLECTION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'garbage-collection',
  legend: [
    { state: 'active', label: 'Being visited' },
    { state: 'frontier', label: 'Waiting (grey)' },
    { state: 'found', label: 'Reachable: kept' },
    { state: 'removed', label: 'Garbage: freed' },
    { state: 'visited', label: 'Old generation' },
  ],
  help: 'Pointers as A>B (object A holds a pointer to B), separated by commas; a lone name is an object nobody points to. Roots are the variables the program can still use. At most 14 objects.',
  fields: [
    {
      id: 'mode',
      label: 'Collector',
      kind: 'choice',
      default: 'mark-sweep',
      options: [
        { id: 'mark-sweep', label: 'Mark and sweep' },
        { id: 'copying', label: 'Copying' },
        { id: 'generational', label: 'Generational' },
      ],
    },
    {
      id: 'pointers',
      label: 'Pointers',
      kind: 'text',
      default: 'A>B, B>C, C>A, A>D, E>F, F>E, G>H, D>H, I',
    },
    { id: 'roots', label: 'Roots', kind: 'text', default: 'A, G' },
    { id: 'old', label: 'Old objects (generational)', kind: 'text', default: 'A, B, E' },
  ],
  examples: [
    { label: 'Copying the same heap', values: { mode: 'copying' } },
    { label: 'Generational: a minor collection', values: { mode: 'generational' } },
    {
      label: 'A long list, half dropped',
      values: { pointers: 'A>B, B>C, C>D, D>E, E>F, F>G, G>H', roots: 'E', old: 'A, B' },
    },
  ],
  code: (v) =>
    v['mode'] === 'copying'
      ? [
          'copy every object a root points to into the empty to-space',
          'leave a forwarding address behind in the from-space',
          'scan the to-space left to right: copy every object it points to that is not copied yet',
          'until the scan pointer meets the free pointer',
          'swap the spaces: everything left in the from-space is garbage',
        ]
      : v['mode'] === 'generational'
        ? [
            'young objects die young: collect only the young generation (a minor GC)',
            'roots: the program’s roots into young objects, plus the remembered set',
            'remembered set: old objects that point to young ones (kept by a write barrier)',
            'trace young objects only; never walk into the old generation',
            'promote the survivors to the old generation; the young space is empty again',
          ]
        : [
            'mark: put the objects the roots point to on a stack (grey)',
            '  pop one, mark it (black), push the unmarked objects it points to',
            'sweep: walk the whole heap from address 0',
            '  unmarked: free it; marked: clear the mark for next time',
            'done',
          ],
  random: (rand) => {
    const n = 6 + Math.floor(rand() * 6);
    const names = 'ABCDEFGHIJKL'.slice(0, n).split('');
    const pointers = names.map((a) => (rand() < 0.8 ? `${a}>${names[Math.floor(rand() * n)]}` : a));
    return {
      mode: ['mark-sweep', 'copying', 'generational'][Math.floor(rand() * 3)],
      pointers: pointers.join(', '),
      roots: names.filter(() => rand() < 0.3).join(', ') || 'A',
      old: names.filter(() => rand() < 0.4).join(', '),
    };
  },
  run: (v) => {
    const h = parseHeap(v['pointers'], v['roots']);
    if (!h.roots.length)
      throw new InputError('Name at least one root – with no roots, everything is garbage.');
    const mode = v['mode'];
    if (mode === 'copying') return copying(h);
    if (mode === 'generational') return generational(h, v['old']);
    return markAndSweep(h);
  },
};

function markAndSweep(h: Heap) {
  const marked = new Set<string>();
  const grey: string[] = [];
  const freed = new Set<string>();
  let focus = '';
  let sweep = -1;
  let swept = false;
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'marked', value: marked.size },
      { label: 'freed', value: freed.size },
    ],
    panels: [
      heapGraph(
        'objects and pointers',
        h,
        (n) => ({
          state:
            n === focus
              ? 'active'
              : freed.has(n)
                ? 'removed'
                : marked.has(n)
                  ? 'found'
                  : grey.includes(n)
                    ? 'frontier'
                    : swept
                      ? 'muted'
                      : undefined,
        }),
        undefined,
        freed,
      ),
      cells(
        'mark stack',
        grey.length ? grey : ['–'],
        (i) => (grey.length ? (i === grey.length - 1 ? 'active' : 'frontier') : 'muted'),
        () => '',
      ),
      cells(
        'heap memory (address order)',
        h.objects.map((n) => (freed.has(n) ? FREE : n)),
        (i) =>
          i === sweep
            ? 'active'
            : freed.has(h.objects[i])
              ? 'removed'
              : marked.has(h.objects[i])
                ? 'found'
                : undefined,
        (i) => (marked.has(h.objects[i]) ? '✓' : String(i)),
        sweep >= 0 && sweep < h.objects.length
          ? [{ index: sweep, label: 'sweep', tone: 'active' }]
          : [],
      ),
    ],
  }));
  const vars = () => ({ marked: marked.size, freed: freed.size, stack: grey.join(' ') || '–' });

  t.snap(
    'Goal: find the objects the program can never use again and free their memory. An object is alive if a chain of pointers leads to it from a root (a variable). Mark and sweep first marks everything reachable, then sweeps the whole heap and frees the rest.',
    -1,
    vars(),
  );
  grey.push(...h.roots);
  t.snap(`Push the objects the roots point to: ${h.roots.join(', ')}.`, 0, vars());
  while (grey.length) {
    const n = grey.pop()!;
    if (marked.has(n)) continue;
    marked.add(n);
    focus = n;
    const fresh = h.refs.get(n)!.filter((m) => !marked.has(m) && !grey.includes(m));
    grey.push(...fresh);
    t.snap(
      `Pop ${n} and mark it.${fresh.length ? ` It points to ${fresh.join(', ')}: push ${fresh.length > 1 ? 'them' : 'it'}.` : h.refs.get(n)!.length ? ' Everything it points to is already marked or waiting.' : ' It points to nothing.'}`,
      1,
      vars(),
    );
  }
  focus = '';
  swept = true;
  t.snap(
    `The stack is empty: ${plural(marked.size, 'object')} reachable. Cycles cost nothing extra – a mark is set only once.`,
    2,
    vars(),
  );
  for (sweep = 0; sweep < h.objects.length; sweep++) {
    const n = h.objects[sweep];
    if (marked.has(n)) continue;
    freed.add(n);
    t.snap(`Address ${sweep}: ${n} has no mark – nothing can reach it. Free it.`, 3, vars());
  }
  sweep = -1;
  const holes = markSweep(h).holes;
  marked.clear();
  return t.finish(
    `${plural(freed.size, 'object')} freed${freed.size ? `: ${[...freed].join(', ')}` : ''}. The marks are cleared for the next collection. Objects never move, so the free memory is ${plural(holes, 'hole')} between live objects – fragmentation.`,
    4,
    { freed: freed.size, live: h.objects.length - freed.size, holes },
  );
}

function copying(h: Heap) {
  const to: string[] = [];
  const forwarded = new Map<string, number>();
  let scan = 0;
  let focus = '';
  let done = false;
  const t = new SceneTracer(() => ({
    chips: [{ label: 'copied', value: to.length }],
    panels: [
      heapGraph('objects and pointers', h, (n) => ({
        state:
          n === focus
            ? 'active'
            : forwarded.has(n)
              ? to.indexOf(n) < scan
                ? 'found'
                : 'frontier'
              : done
                ? 'removed'
                : undefined,
      })),
      cells(
        'from-space',
        h.objects.map((n) => (done ? FREE : n)),
        (i) => (done ? 'muted' : forwarded.has(h.objects[i]) ? 'muted' : undefined),
        (i) =>
          forwarded.has(h.objects[i]) && !done ? `→${forwarded.get(h.objects[i])}` : String(i),
      ),
      cells(
        'to-space',
        h.objects.map((_, i) => to[i] ?? FREE),
        (i) =>
          i >= to.length
            ? undefined
            : h.objects[i] && to[i] === focus
              ? 'active'
              : i < scan
                ? 'found'
                : 'frontier',
        undefined,
        [
          ...(scan < h.objects.length
            ? [{ index: scan, label: 'scan', tone: 'active' as const }]
            : []),
          ...(to.length < h.objects.length
            ? [{ index: to.length, label: 'free', tone: 'compare' as const }]
            : []),
        ],
      ),
    ],
  }));
  const vars = () => ({ scan, free: to.length });
  const copy = (n: string, why: string) => {
    if (forwarded.has(n)) return false;
    forwarded.set(n, to.length);
    to.push(n);
    focus = n;
    t.snap(
      `Copy ${n} to to-space address ${to.length - 1} (${why}) and leave the forwarding address →${to.length - 1} in the from-space.`,
      1,
      vars(),
    );
    return true;
  };

  t.snap(
    'Goal: free the garbage by copying only the live objects. The heap is split into two halves; the program used the from-space. The collector copies every reachable object into the empty to-space, packed together, and then simply forgets the from-space – garbage is never even looked at.',
    -1,
    vars(),
  );
  for (const r of h.roots) copy(r, 'a root points to it');
  focus = '';
  while (scan < to.length) {
    const n = to[scan];
    focus = n;
    const kids = h.refs.get(n)!;
    const old = kids.filter((k) => forwarded.has(k));
    t.snap(
      `Scan ${n} at address ${scan}: ${kids.length ? `it points to ${kids.join(', ')}.${old.length ? ` ${old.join(', ')} ${old.length > 1 ? 'are' : 'is'} already copied – follow the forwarding address and update the pointer.` : ''}` : 'it points to nothing.'}`,
      2,
      vars(),
    );
    for (const k of kids) copy(k, `${n} points to it`);
    scan++;
  }
  focus = '';
  t.snap(
    `The scan pointer has caught up with the free pointer at ${to.length}: every live object is copied.`,
    3,
    vars(),
  );
  done = true;
  const dead = h.objects.length - to.length;
  return t.finish(
    `Swap the spaces. ${plural(to.length, 'live object')} now sit side by side from address 0, the free memory is one block, and the ${plural(dead, 'dead object')} cost no work at all. The price: half the memory is always empty.`,
    4,
    { copied: to.length, freed: dead, order: to.join(' ') },
  );
}

function generational(h: Heap, oldText: string | undefined) {
  const oldList = (oldText ?? '').split(/[,;\s]+/).filter(Boolean);
  for (const n of oldList)
    if (!h.objects.includes(n))
      throw new InputError(`The old object ${n} is not one of the objects.`);
  const old = new Set(oldList);
  const r = minor(h, old);
  const reached = new Set<string>();
  const promoted = new Set<string>();
  const freed = new Set<string>();
  let focus = '';
  let showRemembered = false;
  const t = new SceneTracer(() => {
    const young = h.objects.filter((n) => !old.has(n) && !promoted.has(n) && !freed.has(n));
    const olds = h.objects.filter((n) => old.has(n) || promoted.has(n));
    return {
      chips: [
        { label: 'young', value: young.length },
        { label: 'old', value: olds.length },
      ],
      panels: [
        heapGraph(
          'objects and pointers',
          h,
          (n) => ({
            state:
              n === focus
                ? 'active'
                : freed.has(n)
                  ? 'removed'
                  : promoted.has(n) || reached.has(n)
                    ? 'found'
                    : old.has(n)
                      ? 'visited'
                      : undefined,
            badge: old.has(n) || promoted.has(n) ? 'old' : 'young',
            sub: showRemembered && r.remembered.includes(n) ? 'remembered' : undefined,
          }),
          (a, b) => (showRemembered && old.has(a) && !old.has(b) ? 'compare' : undefined),
          freed,
        ),
        cells(
          'young generation (nursery)',
          young.length ? young : [FREE],
          (i) =>
            young[i] && reached.has(young[i]) ? 'found' : young[i] === focus ? 'active' : undefined,
          () => '',
        ),
        cells(
          'old generation',
          olds,
          (i) => (promoted.has(olds[i]) ? 'new' : 'visited'),
          () => '',
        ),
      ],
    };
  });
  const vars = () => ({ survivors: reached.size, remembered: r.remembered.join(' ') || '–' });

  t.snap(
    'Goal: collect garbage often but cheaply. Most objects die young, so new objects go into a small young generation that is collected on its own (a minor collection). Only survivors move to the old generation, which is collected rarely.',
    -1,
    vars(),
  );
  showRemembered = true;
  t.snap(
    r.remembered.length
      ? `Old objects that point to young ones – ${r.remembered.join(', ')} – are in the remembered set. A write barrier added them when the pointer was stored. They count as roots, so the collector never has to look through the whole old generation.`
      : 'No old object points to a young one, so the remembered set is empty: only the real roots matter.',
    2,
    vars(),
  );
  const starts = [
    ...h.roots.filter((x) => !old.has(x)),
    ...r.remembered.flatMap((x) => h.refs.get(x)!.filter((m) => !old.has(m))),
  ];
  const stack = [...new Set(starts)];
  t.snap(
    `Start from the young objects the roots and the remembered set point to: ${stack.join(', ') || 'none'}.`,
    1,
    vars(),
  );
  while (stack.length) {
    const n = stack.pop()!;
    if (reached.has(n)) continue;
    reached.add(n);
    focus = n;
    const kids = h.refs.get(n)!;
    const youngKids = kids.filter((m) => !old.has(m) && !reached.has(m));
    const oldKids = kids.filter((m) => old.has(m));
    stack.push(...youngKids);
    t.snap(
      `${n} survives.${youngKids.length ? ` Follow its pointers to ${youngKids.join(', ')}.` : ''}${oldKids.length ? ` It points to old ${oldKids.join(', ')} – not followed: the old generation is not collected now.` : ''}`,
      3,
      vars(),
    );
  }
  focus = '';
  for (const n of r.freed) freed.add(n);
  for (const n of r.survivors) promoted.add(n);
  const nepotism = r.survivors.filter((n) => !reachable(h).has(n));
  const floating = [...old].filter((n) => !reachable(h).has(n));
  return t.finish(
    `${plural(r.survivors.length, 'survivor')} promoted to the old generation, ${plural(r.freed.length, 'young object')} freed – without touching ${plural(old.size, 'old object')}.${nepotism.length ? ` ${nepotism.join(', ')} survived only because a dead old object remembers ${nepotism.length > 1 ? 'them' : 'it'}.` : ''}${floating.length ? ` Dead old ${floating.join(', ')} wait for the next full collection.` : ''}`,
    4,
    { promoted: r.survivors.length, freed: r.freed.length },
  );
}
