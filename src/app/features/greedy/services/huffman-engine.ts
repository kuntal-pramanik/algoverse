import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { Frame, FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { HuffmanCode, HuffmanState } from '../models/greedy';

export const HUFFMAN_CODE: readonly string[] = [
  'count how often every character appears',
  'put one leaf per character into a min-priority-queue',
  'while the queue holds more than one node',
  '  x ← extract-min(); y ← extract-min()',
  '  z ← node(freq = x.freq + y.freq, left = x, right = y)',
  '  insert z into the queue',
  'root ← the only node left; left edge = 0, right edge = 1',
  'code(char) ← the 0/1 labels on the path root → leaf',
];

interface HNode {
  readonly id: string;
  readonly freq: number;
  readonly seq: number;
  readonly char?: string;
  readonly left?: HNode;
  readonly right?: HNode;
}

const show = (c: string): string => (c === ' ' ? '␣' : c);

/** Huffman coding: greedy merging of the two rarest subtrees. */
@Injectable({ providedIn: 'root' })
export class HuffmanEngine {
  frequencies(text: string): { char: string; freq: number }[] {
    const m = new Map<string, number>();
    for (const c of text) m.set(c, (m.get(c) ?? 0) + 1);
    return [...m.entries()]
      .map(([char, freq]) => ({ char, freq }))
      .sort((a, b) => a.freq - b.freq || a.char.localeCompare(b.char));
  }

  /** Empty canvas before running. */
  initial(text: string): HuffmanState {
    const leaves = this.leaves(text);
    return { ...this.draw(leaves, new Map()), codes: [] };
  }

  generate(text: string): Frame<HuffmanState>[] {
    const rec = new FrameRecorder<HuffmanState>();
    const freqs = this.frequencies(text);
    let queue = this.leaves(text);
    const states = new Map<string, VisualState>();
    const codes: HuffmanCode[] = [];
    const edgeStates = new Map<string, VisualState>();
    // eslint-disable-next-line prefer-const -- read by snap() before it is assigned at the end
    let bits: HuffmanState['bits'];

    const snap = (note: string, line: number, vars: Record<string, VarValue> = {}) =>
      rec.add({
        state: { ...this.draw(queue, states, edgeStates, codes), codes: [...codes], bits },
        note,
        line,
        vars: { ...vars, 'queue size': queue.length },
      });

    snap(
      `Goal: give every character a binary code so the whole text "${text}" needs as few bits as possible. Greedy idea: frequent characters should get short codes, so we keep joining the two RAREST groups – they end up deepest in the tree (longest codes).`,
      0,
      { length: text.length, distinct: freqs.length },
    );
    snap(
      `Count characters: ${freqs.map((f) => `${show(f.char)}=${f.freq}`).join(', ')}. Each becomes a leaf, ordered by frequency in a min-priority-queue (smallest first).`,
      1,
    );

    let seq = queue.length;
    while (queue.length > 1 && !rec.truncated) {
      const [x, y, ...rest] = queue;
      states.set(x.id, 'compare');
      states.set(y.id, 'compare');
      snap(
        `Take the two smallest: ${label(x)} (${x.freq}) and ${label(y)} (${y.freq}). Joining the rarest ones first pushes them deeper, where long codes hurt the least.`,
        3,
        { x: `${label(x)} = ${x.freq}`, y: `${label(y)} = ${y.freq}` },
      );
      const z: HNode = { id: `n${seq}`, freq: x.freq + y.freq, seq: seq++, left: x, right: y };
      states.delete(x.id);
      states.delete(y.id);
      states.set(z.id, 'new');
      queue = [z, ...rest];
      snap(
        `Create a parent with frequency ${x.freq} + ${y.freq} = ${z.freq}; ${label(x)} becomes its left child (0), ${label(y)} its right child (1).`,
        4,
        { 'z.freq': `${x.freq} + ${y.freq} = ${z.freq}` },
      );
      queue = sortQueue(queue);
      snap(
        `Put the new node (${z.freq}) back into the queue at its sorted place. ${queue.length} node${queue.length === 1 ? '' : 's'} left.`,
        5,
      );
      states.delete(z.id);
    }

    const root = queue[0];
    snap(
      `Only one node is left – it is the root of the Huffman tree (total frequency ${root.freq}). Left edges read 0, right edges read 1.`,
      6,
    );

    // assign codes, left first
    const walk = (n: HNode, code: string, path: HNode[]) => {
      if (rec.truncated) return;
      if (n.char !== undefined) {
        const c = code || '0';
        codes.push({ char: n.char, freq: n.freq, code: c });
        states.clear();
        edgeStates.clear();
        path.forEach((p) => states.set(p.id, 'path'));
        states.set(n.id, 'found');
        path.forEach((p, i) => {
          const child = path[i + 1] ?? n;
          edgeStates.set(`${p.id}-${child.id}`, 'path');
        });
        snap(
          `Walk from the root to "${show(n.char)}": ${c.split('').join(' → ')} gives code ${c} (${c.length} bit${c.length === 1 ? '' : 's'}, used ${n.freq}× → ${n.freq * c.length} bits).`,
          7,
          { char: show(n.char), code: c, cost: `${n.freq} × ${c.length} = ${n.freq * c.length}` },
        );
        return;
      }
      walk(n.left!, code + '0', [...path, n]);
      walk(n.right!, code + '1', [...path, n]);
    };
    walk(root, '', []);

    states.clear();
    edgeStates.clear();
    const huffman = codes.reduce((s, c) => s + c.freq * c.code.length, 0);
    const fixed = text.length * Math.max(1, Math.ceil(Math.log2(freqs.length)));
    bits = { huffman, fixed, ascii: text.length * 8 };
    snap(
      `Done! The text needs ${huffman} bits with Huffman codes vs ${fixed} bits with a fixed-length code and ${text.length * 8} bits in 8-bit ASCII – a ${Math.round((1 - huffman / (text.length * 8)) * 100)}% saving. No code is a prefix of another, so the bits decode unambiguously.`,
      7,
      { 'Σ f×len': huffman, 'fixed bits': fixed, 'ascii bits': text.length * 8 },
    );
    return rec.frames();
  }

  /** Huffman total cost (bits) for verification. */
  cost(text: string): number {
    const f = this.frequencies(text).map((x) => x.freq);
    if (f.length === 1) return f[0];
    let total = 0;
    while (f.length > 1) {
      f.sort((a, b) => a - b);
      const s = f.shift()! + f.shift()!;
      total += s;
      f.push(s);
    }
    return total;
  }

  private leaves(text: string): HNode[] {
    return this.frequencies(text).map((f, i) => ({
      id: `c${f.char.charCodeAt(0)}`,
      freq: f.freq,
      seq: i,
      char: f.char,
    }));
  }

  /** Lays out the current forest (queue order, left → right). */
  private draw(
    queue: readonly HNode[],
    states: ReadonlyMap<string, VisualState>,
    edgeStates: ReadonlyMap<string, VisualState> = new Map(),
    codes: readonly HuffmanCode[] = [],
  ): { nodes: GraphNodeDatum[]; edges: GraphEdgeDatum[]; queue: CellDatum[] } {
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    const codeOf = new Map(codes.map((c) => [c.char, c.code]));
    let offset = 0;
    for (const root of queue) {
      const pos = layoutTree<HNode>(
        root,
        (n) => (n.left ? [n.left, n.right] : []),
        (n) => n.id,
        { xGap: 50, yGap: 72, pad: 0 },
      );
      const xs = [...pos.values()].map((p) => p.x);
      const min = Math.min(...xs);
      const width = Math.max(...xs) - min;
      const visit = (n: HNode) => {
        const p = pos.get(n.id)!;
        nodes.push({
          id: n.id,
          x: offset + p.x - min,
          y: p.y,
          label: n.char !== undefined ? show(n.char) : String(n.freq),
          sub: n.char !== undefined ? `×${n.freq}` : undefined,
          badge: n.char !== undefined ? codeOf.get(n.char) : undefined,
          shape: n.char !== undefined ? 'rect' : 'circle',
          state: states.get(n.id) ?? (n.char !== undefined ? 'default' : 'visited'),
        });
        if (n.left && n.right) {
          for (const [child, bit] of [
            [n.left, '0'],
            [n.right, '1'],
          ] as const) {
            const id = `${n.id}-${child.id}`;
            edges.push({ id, from: n.id, to: child.id, label: bit, state: edgeStates.get(id) });
            visit(child);
          }
        }
      };
      visit(root);
      offset += width + 80;
    }
    const cells: CellDatum[] = queue.map((n) => ({
      id: n.id,
      value: n.char !== undefined ? `${show(n.char)}:${n.freq}` : `∑${n.freq}`,
      state: states.get(n.id),
    }));
    return { nodes, edges, queue: cells };
  }
}

const label = (n: HNode): string => (n.char !== undefined ? `"${show(n.char)}"` : `node ${n.freq}`);

const sortQueue = (q: readonly HNode[]): HNode[] =>
  [...q].sort((a, b) => a.freq - b.freq || a.seq - b.seq);
