import { Frame } from './frame';

/** What makes a step worth a tick on the timeline. */
export type MarkerKind = 'swap' | 'call' | 'found' | 'key';

export interface TimelineMarker {
  readonly index: number;
  readonly kind: MarkerKind;
}

export const MARKER_LABELS: Readonly<Record<MarkerKind, string>> = {
  swap: 'Swap or move',
  call: 'New recursive call',
  found: 'Something found or finished',
  key: 'A code line runs for the first time',
};

/** Most ticks shown at once; denser runs keep one tick per stretch. */
export const MAX_MARKERS = 60;

const SWAP = 1;
const FOUND = 2;

/** Looks for the visual states "swap" and "found" anywhere in a frame's state. */
function scan(value: unknown, seen: WeakMap<object, number>): number {
  if (value === 'swap') return SWAP;
  if (value === 'found') return FOUND;
  if (typeof value !== 'object' || value === null) return 0;
  const known = seen.get(value);
  if (known !== undefined) return known; // frames of a run share many sub-objects
  let mask = 0;
  seen.set(value, mask);
  for (const v of Object.values(value)) mask |= scan(v, seen);
  seen.set(value, mask);
  return mask;
}

/**
 * Finds the steps worth jumping to: swaps, new recursive calls, results and the first time each
 * pseudocode line runs. Works for every visualizer because it only reads the shared frame fields.
 * When ticks would crowd, each stretch of the timeline keeps its rarest kind.
 */
export function timelineMarkers(
  frames: readonly Frame<unknown>[],
  max = MAX_MARKERS,
): TimelineMarker[] {
  const seen = new WeakMap<object, number>();
  const lines = new Set<number>();
  const all: TimelineMarker[] = [];
  let before = 0;
  let calls = 0;
  frames.forEach((f, index) => {
    const mask = scan(f.state, seen);
    const size = f.calls?.size ?? 0;
    const line = f.line ?? -1;
    const firstTime = line >= 0 && !lines.has(line);
    if (line >= 0) lines.add(line);
    const kind: MarkerKind | null =
      index === 0
        ? null
        : mask & SWAP
          ? 'swap'
          : size > calls
            ? 'call'
            : mask & FOUND && !(before & FOUND)
              ? 'found'
              : firstTime
                ? 'key'
                : null;
    if (kind) all.push({ index, kind });
    before = mask;
    calls = size;
  });
  if (all.length <= max) return all;

  const count = { swap: 0, call: 0, found: 0, key: 0 };
  for (const m of all) count[m.kind]++;
  const slots = new Map<number, TimelineMarker>();
  for (const m of all) {
    const slot = Math.floor((m.index / frames.length) * max);
    const held = slots.get(slot);
    if (!held || count[m.kind] < count[held.kind]) slots.set(slot, m);
  }
  return [...slots.values()];
}

/**
 * Next frame after `from` that runs pseudocode line `line`, starting over at the beginning when
 * there is none. Returns -1 when the line never runs.
 */
export function nextRunOfLine(
  frames: readonly Frame<unknown>[],
  line: number,
  from: number,
): number {
  for (let k = 1; k <= frames.length; k++) {
    const i = (from + k) % frames.length;
    if (frames[i].line === line) return i;
  }
  return -1;
}
