import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphPanel, graphPanel } from '../../../ui/scene-view/scene';

/** Objects in allocation order, their pointers, and the roots (variables on the stack). */
export interface Heap {
  readonly objects: readonly string[];
  readonly refs: ReadonlyMap<string, readonly string[]>;
  readonly roots: readonly string[];
}

const MAX_OBJECTS = 14;
const NAME = /^[A-Za-z][A-Za-z0-9]?$/;

/** "A>B, B>C, D" plus "A" → a heap. Objects are allocated in the order they first appear. */
export function parseHeap(pointers: string | undefined, roots: string | undefined): Heap {
  const objects: string[] = [];
  const refs = new Map<string, string[]>();
  const add = (n: string) => {
    if (!NAME.test(n))
      throw new InputError(
        `"${n}" is not an object name: use one or two letters or digits, starting with a letter.`,
      );
    if (!objects.includes(n)) {
      objects.push(n);
      refs.set(n, []);
    }
  };
  const parts = (pointers ?? '').split(/[,;\s]+/).filter(Boolean);
  if (!parts.length) throw new InputError('List the pointers between objects, e.g. A>B, B>C, D>D.');
  for (const p of parts) {
    const ends = p.split(/->|>|→/);
    if (ends.length > 2 || ends.some((e) => !e))
      throw new InputError(`"${p}" should look like A>B (A points to B) or just A.`);
    ends.forEach(add);
    if (ends.length === 2 && !refs.get(ends[0])!.includes(ends[1]))
      refs.get(ends[0])!.push(ends[1]);
  }
  if (objects.length > MAX_OBJECTS)
    throw new InputError(`Keep it to at most ${MAX_OBJECTS} objects.`);
  const r = (roots ?? '').split(/[,;\s]+/).filter(Boolean);
  for (const n of r)
    if (!objects.includes(n)) throw new InputError(`The root ${n} is not one of the objects.`);
  return { objects, refs, roots: [...new Set(r)] };
}

/** Objects reachable from the given starting points. */
export function reachable(h: Heap, from: readonly string[] = h.roots): Set<string> {
  const seen = new Set<string>();
  const todo = [...from];
  while (todo.length) {
    const n = todo.pop()!;
    if (seen.has(n)) continue;
    seen.add(n);
    todo.push(...h.refs.get(n)!);
  }
  return seen;
}

/** Objects in columns by distance from the roots; unreachable ones in the last column. */
export function heapGraph(
  label: string,
  h: Heap,
  look: (n: string) => { state?: VisualState; sub?: string; badge?: string },
  edgeState: (a: string, b: string) => VisualState | undefined = () => undefined,
  hidden: ReadonlySet<string> = new Set(),
): GraphPanel {
  const depth = new Map<string, number>();
  let layer = [...h.roots];
  for (let d = 1; layer.length; d++) {
    const next: string[] = [];
    for (const n of layer) {
      if (depth.has(n)) continue;
      depth.set(n, d);
      next.push(...h.refs.get(n)!);
    }
    layer = next.filter((n) => !depth.has(n));
  }
  const last = Math.max(1, ...depth.values()) + 1;
  const columns = new Map<number, string[]>();
  for (const n of h.objects) {
    const d = depth.get(n) ?? last;
    columns.set(d, [...(columns.get(d) ?? []), n]);
  }
  const at = new Map<string, { x: number; y: number }>();
  for (const [d, ns] of columns)
    ns.forEach((n, i) => at.set(n, { x: d * 110, y: (i - (ns.length - 1) / 2) * 76 }));
  const rootY = (i: number) => (i - (h.roots.length - 1) / 2) * 76;
  const nodes = [
    ...h.roots.map((r, i) => ({
      id: `root:${r}`,
      x: 0,
      y: rootY(i),
      label: 'root',
      shape: 'rect' as const,
      state: 'muted' as VisualState,
    })),
    ...h.objects
      .filter((n) => !hidden.has(n))
      .map((n) => ({ id: n, ...at.get(n)!, label: n, ...look(n) })),
  ];
  const edges = [
    ...h.roots.map((r) => ({
      id: `root:${r}>${r}`,
      from: `root:${r}`,
      to: r,
      directed: true,
      dashed: true,
    })),
    ...h.objects.flatMap((a) =>
      hidden.has(a)
        ? []
        : h.refs
            .get(a)!
            .filter((b) => !hidden.has(b))
            .map((b) => ({
              id: `${a}>${b}`,
              from: a,
              to: b,
              directed: true,
              state: edgeState(a, b),
              curve: a === b ? undefined : h.refs.get(b)!.includes(a) ? 22 : undefined,
            })),
    ),
  ];
  return graphPanel(label, nodes, edges, 22);
}
