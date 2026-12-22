import { InputError, parseOneInt } from '../../../shared/input/parse';
import { circleLayout } from '../../../shared/geometry/tree-layout';

/** One number written after an edge, e.g. its weight. */
export interface EdgeNumber {
  readonly name: string;
  readonly lo: number;
  readonly hi: number;
  /** Used when the number is left out; without it the number is required. */
  readonly fallback?: number;
}

export interface EdgeListRules {
  /** `A>B` (one way) or `A-B` (both ways). */
  readonly directed: boolean;
  /** Shown in error messages, e.g. "A>B 4/2". */
  readonly example: string;
  readonly numbers: readonly EdgeNumber[];
  readonly maxEdges: number;
  readonly maxNodes: number;
}

export interface ListedEdge {
  readonly from: string;
  readonly to: string;
  readonly nums: readonly number[];
}

export interface EdgeList {
  /** Vertex names, sorted. */
  readonly names: readonly string[];
  readonly edges: readonly ListedEdge[];
}

const EDGE = /^([A-Z0-9]{1,2})\s*(->|>|→|-)\s*([A-Z0-9]{1,2})(?=$|\s|\/)(.*)$/;

/** Reads "A-B 3, B-C 4" (or "A>B 4/2" when directed) or throws an {@link InputError}. */
export function parseEdgeList(text: string | undefined, rules: EdgeListRules): EdgeList {
  const parts = (text ?? '')
    .split(/[,;\n]+/)
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
  if (!parts.length) throw new InputError(`Enter some edges first, e.g. ${rules.example}.`);
  if (parts.length > rules.maxEdges)
    throw new InputError(
      `Please use at most ${rules.maxEdges} edges so the drawing stays readable.`,
    );
  const arrow = rules.directed ? '>' : '-';
  const seen = new Set<string>();
  const edges = parts.map((p): ListedEdge => {
    const m = EDGE.exec(p);
    const isArrow = m && (m[2] === '-' ? !rules.directed : rules.directed);
    if (!m || !isArrow)
      throw new InputError(
        `"${p}" is not an edge. Write it like ${rules.example}${rules.directed ? ' (an arrow > for the direction)' : ''}.`,
      );
    const [, from, , to, rest] = m;
    if (from === to) throw new InputError(`"${p}" goes from ${from} to itself; leave it out.`);
    const key = rules.directed ? `${from}>${to}` : [from, to].sort().join('-');
    if (seen.has(key))
      throw new InputError(`The edge ${from}${arrow}${to} is listed twice; list every edge once.`);
    seen.add(key);
    const tokens = rest.split(/[\s/]+/).filter(Boolean);
    if (tokens.length > rules.numbers.length)
      throw new InputError(`"${p}" has too many numbers. Write it like ${rules.example}.`);
    const nums = rules.numbers.map((r, i) => {
      if (tokens[i] === undefined) {
        if (r.fallback === undefined)
          throw new InputError(`"${p}" needs its ${r.name}. Write it like ${rules.example}.`);
        return r.fallback;
      }
      return parseOneInt(tokens[i], `the ${r.name} of ${from}${arrow}${to}`, r.lo, r.hi);
    });
    return { from, to, nums };
  });
  const names = [...new Set(edges.flatMap((e) => [e.from, e.to]))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  if (names.length > rules.maxNodes)
    throw new InputError(`Please use at most ${rules.maxNodes} vertices (found ${names.length}).`);
  return { names, edges };
}

/** Reads one vertex name from a form field and checks that the graph has it. */
export function pickVertex(text: string | undefined, what: string, names: readonly string[]) {
  const v = (text ?? '').trim().toUpperCase();
  if (!names.includes(v))
    throw new InputError(`The ${what} must be one of the vertices: ${names.join(', ')}.`);
  return v;
}

/** Vertices evenly on a circle, keyed by name. */
export function ringPlaces(
  names: readonly string[],
  r = 140,
): Map<string, { x: number; y: number }> {
  const at = circleLayout(names.length, r + 50, r + 30, r);
  return new Map(names.map((n, i) => [n, at[i]]));
}

/** Vertex names A, B, C… for random inputs. */
export const letters = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

/** Formats a number with a real minus sign and ∞ for unreachable. */
export const num = (x: number): string =>
  x === Infinity ? '∞' : x === -Infinity ? '−∞' : x < 0 ? `−${-x}` : String(x);

/** A number inside a sum: negative ones in brackets, e.g. "3 + (−2)". */
export const term = (x: number): string => (x < 0 ? `(${num(x)})` : num(x));
