import { Injectable } from '@angular/core';
import { layoutTree } from '../../../shared/geometry/tree-layout';
import { FrameRecorder, VarValue } from '../../../shared/player/frame';
import { VisualState } from '../../../shared/visual/visual-state';
import { GraphEdgeDatum, GraphNodeDatum } from '../../../ui/graph-canvas/graph-canvas';
import { CellRow, OpResult, TreeState, TrieModel, TrieNode } from '../models/tree';
import { bookend, mk } from './binary-tree';

export const TRIE_CODE = {
  insert: [
    'insert(word):',
    '  node ← root',
    '  for ch in word',
    '    if ch ∉ node.children: node.children[ch] ← new Node',
    '    node ← node.children[ch]',
    '  node.isEnd ← true',
  ],
  search: [
    'search(word):',
    '  node ← root',
    '  for ch in word',
    '    if ch ∉ node.children: return false',
    '    node ← node.children[ch]',
    '  return node.isEnd',
  ],
  prefix: [
    'startsWith(prefix):',
    '  node ← walk prefix like search (fail → no matches)',
    '  collect every word below node (DFS):',
    '    if n.isEnd: output(prefix + path)',
    '    for each child c: dfs(c)',
  ],
  delete: [
    'delete(word):',
    '  walk the word; fail if missing or not a word',
    '  last.isEnd ← false',
    '  while node has no children and is not an end:',
    '    remove node from its parent; node ← parent',
  ],
};

export const TRIE_SEED = ['tree', 'trie', 'tea', 'ten', 'to', 'tool', 'in', 'inn'];
export const WORD_PATTERN = /^[a-z]{1,10}$/;

type Result = OpResult<TrieModel>;

function cloneTrie(n: TrieNode): TrieNode {
  return { id: n.id, ch: n.ch, end: n.end, children: n.children.map(cloneTrie) };
}

/** Prefix tree operations. */
@Injectable({ providedIn: 'root' })
export class TrieEngine {
  seed(words: readonly string[] = TRIE_SEED): TrieModel {
    let m: TrieModel = { root: { id: 0, ch: '', end: false, children: [] }, nextId: 1 };
    for (const w of words) m = this.insertRaw(m, w).model;
    return m;
  }

  words(m: TrieModel): string[] {
    const out: string[] = [];
    const dfs = (n: TrieNode, acc: string) => {
      if (n.end) out.push(acc);
      n.children.forEach((c) => dfs(c, acc + c.ch));
    };
    dfs(m.root, '');
    return out;
  }

  view(m: TrieModel, marks = new Map<number, VisualState>(), rows?: CellRow[]): TreeState {
    const pos = layoutTree(
      m.root,
      (n) => n.children,
      (n) => n.id,
      { xGap: 46, yGap: 70 },
    );
    const nodes: GraphNodeDatum[] = [];
    const edges: GraphEdgeDatum[] = [];
    const walk = (n: TrieNode) => {
      const p = pos.get(n.id)!;
      nodes.push({
        id: n.id,
        x: p.x,
        y: p.y,
        label: n.ch || 'root',
        state: marks.get(n.id) ?? (n.end ? 'sorted' : undefined),
        badge: n.end ? 'end' : undefined,
      });
      for (const c of n.children) {
        const s = marks.get(c.id);
        edges.push({
          id: `e${c.id}`,
          from: n.id,
          to: c.id,
          state: s && s !== 'muted' ? 'active' : undefined,
        });
        walk(c);
      }
    };
    walk(m.root);
    nodes.sort((a, b) => Number(a.id) - Number(b.id));
    return { nodes, edges, rows };
  }

  insert(model: TrieModel, word: string): Result {
    const r = this.insertRaw(model, word);
    return bookend(
      r,
      `Goal: store "${word}". A trie shares common prefixes: each edge is one letter, and a path from the root spells a word. We follow existing letters and only create nodes for the part that is new.`,
      r.ok
        ? `"${word}" stored. Cost depends only on the word length (${word.length}), not on how many words are stored.`
        : `"${word}" was already stored.`,
    );
  }

  private insertRaw(model: TrieModel, word: string): Result {
    const m = { root: cloneTrie(model.root), nextId: model.nextId };
    const rec = new FrameRecorder<TreeState>();
    const snap = (
      note: string,
      line: number,
      marks: Map<number, VisualState>,
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(m, marks), note, line, vars });
    let node = m.root;
    const path: number[] = [node.id];
    const marks = (extra: [number, VisualState][] = []) =>
      mk(...path.map<[number, VisualState]>((id) => [id, 'visited']), ...extra);
    snap(`Start at the root.`, 1, marks([[node.id, 'active']]), { word });
    let created = 0;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      let child = node.children.find((c) => c.ch === ch);
      if (!child) {
        child = { id: m.nextId++, ch, end: false, children: [] };
        node.children = [...node.children, child].sort((a, b) => a.ch.localeCompare(b.ch));
        created++;
        path.push(child.id);
        snap(
          `No '${ch}' edge below "${word.slice(0, i)}" yet → create a node for '${ch}'.`,
          3,
          marks([[child.id, 'new']]),
          { i, ch, prefix: word.slice(0, i + 1), created },
        );
      } else {
        path.push(child.id);
        snap(
          `'${ch}' already exists (shared prefix "${word.slice(0, i + 1)}") → just follow it.`,
          4,
          marks([[child.id, 'active']]),
          { i, ch, prefix: word.slice(0, i + 1), created },
        );
      }
      node = child;
    }
    const already = node.end;
    node.end = true;
    snap(
      already
        ? `"${word}" was already marked as a word.`
        : `Mark the last node as end-of-word so we know "${word}" is a complete word (not just a prefix).`,
      5,
      marks([[node.id, 'found']]),
      { word, created },
    );
    return { frames: rec.frames(), model: m, code: TRIE_CODE.insert, ok: !already };
  }

  search(model: TrieModel, word: string): Result {
    const rec = new FrameRecorder<TreeState>();
    const path: number[] = [model.root.id];
    const marks = (extra: [number, VisualState][] = []) =>
      mk(...path.map<[number, VisualState]>((id) => [id, 'visited']), ...extra);
    const snap = (
      note: string,
      line: number,
      m: Map<number, VisualState>,
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(model, m), note, line, vars });
    let node: TrieNode = model.root;
    snap('Start at the root.', 1, marks([[node.id, 'active']]), { word });
    let ok = true;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      const child = node.children.find((c) => c.ch === ch);
      if (!child) {
        snap(
          `No '${ch}' edge after "${word.slice(0, i)}" → "${word}" cannot be stored.`,
          3,
          marks([[node.id, 'removed']]),
          { i, ch, found: false },
        );
        ok = false;
        break;
      }
      node = child;
      path.push(child.id);
      snap(`Follow '${ch}' → prefix "${word.slice(0, i + 1)}".`, 4, marks([[child.id, 'active']]), {
        i,
        ch,
      });
    }
    if (ok) {
      ok = node.end;
      snap(
        ok
          ? `All letters matched and the node is marked end-of-word → "${word}" is in the trie.`
          : `All letters matched, but this node is not an end-of-word: "${word}" is only a prefix of other words.`,
        5,
        marks([[node.id, ok ? 'found' : 'compare']]),
        { word, isEnd: node.end, found: ok },
      );
    }
    return bookend(
      { frames: rec.frames(), model, code: TRIE_CODE.search, ok },
      `Goal: check if "${word}" is a stored word. We follow one edge per letter; if an edge is missing we can stop immediately.`,
      ok ? `Found "${word}" in ${word.length} steps.` : `"${word}" is not a stored word.`,
    );
  }

  prefix(model: TrieModel, prefix: string): Result {
    const rec = new FrameRecorder<TreeState>();
    const path: number[] = [model.root.id];
    const found: string[] = [];
    const row = (): CellRow[] => [
      {
        label: `words starting with "${prefix}"`,
        cells: found.map((w, i) => ({ id: `w${i}`, value: w, state: 'found' as VisualState })),
      },
    ];
    const marks = (extra: [number, VisualState][] = []) =>
      mk(...path.map<[number, VisualState]>((id) => [id, 'visited']), ...extra);
    const snap = (
      note: string,
      line: number,
      m: Map<number, VisualState>,
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(model, m, row()), note, line, vars });
    let node: TrieNode = model.root;
    let ok = true;
    for (let i = 0; i < prefix.length; i++) {
      const child = node.children.find((c) => c.ch === prefix[i]);
      if (!child) {
        ok = false;
        snap(
          `No '${prefix[i]}' edge – no word starts with "${prefix}".`,
          1,
          marks([[node.id, 'removed']]),
          { prefix },
        );
        break;
      }
      node = child;
      path.push(child.id);
      snap(`Walk the prefix: '${prefix[i]}'.`, 1, marks([[child.id, 'active']]), { prefix, i });
    }
    if (ok) {
      const dfs = (n: TrieNode, acc: string) => {
        path.push(n.id);
        if (n.end) {
          found.push(acc);
          snap(`"${acc}" ends here → add it to the results.`, 3, marks([[n.id, 'found']]), {
            prefix,
            word: acc,
            matches: found.length,
          });
        } else if (n !== node) {
          snap(`Explore '${n.ch}' (path "${acc}").`, 4, marks([[n.id, 'active']]), {
            prefix,
            path: acc,
          });
        }
        n.children.forEach((c) => dfs(c, acc + c.ch));
      };
      dfs(node, prefix);
    }
    return bookend(
      { frames: rec.frames(), model, code: TRIE_CODE.prefix, ok: ok && found.length > 0 },
      `Goal: list every word starting with "${prefix}" – this is how autocomplete works. Walk down the prefix once, then everything in that subtree is a match.`,
      `${found.length} match${found.length === 1 ? '' : 'es'}${found.length ? ': ' + found.join(', ') : ''}.`,
    );
  }

  delete(model: TrieModel, word: string): Result {
    const m = { root: cloneTrie(model.root), nextId: model.nextId };
    const rec = new FrameRecorder<TreeState>();
    const snap = (
      note: string,
      line: number,
      marks: Map<number, VisualState>,
      vars: Record<string, VarValue>,
    ) => rec.add({ state: this.view(m, marks), note, line, vars });
    const chain: TrieNode[] = [m.root];
    for (const ch of word) {
      const c = chain[chain.length - 1].children.find((x) => x.ch === ch);
      if (!c) break;
      chain.push(c);
    }
    const last = chain[chain.length - 1];
    if (chain.length !== word.length + 1 || !last.end) {
      snap(
        `"${word}" is not a stored word – nothing to delete.`,
        1,
        mk(...chain.map<[number, VisualState]>((n) => [n.id, 'visited'])),
        { word },
      );
      return { frames: rec.frames(), model: m, code: TRIE_CODE.delete, ok: false };
    }
    snap(
      `Found the path for "${word}".`,
      1,
      mk(...chain.map<[number, VisualState]>((n) => [n.id, 'visited']), [last.id, 'compare']),
      { word },
    );
    last.end = false;
    snap(`Unmark end-of-word on '${last.ch}'.`, 2, mk([last.id, 'active']), { word });
    for (let i = chain.length - 1; i > 0; i--) {
      const n = chain[i];
      if (n.children.length || n.end) {
        snap(`'${n.ch}' is still needed by another word – stop pruning.`, 3, mk([n.id, 'found']), {
          word,
        });
        break;
      }
      snap(`'${n.ch}' has no children and ends no word → remove it.`, 4, mk([n.id, 'removed']), {
        word,
      });
      chain[i - 1].children = chain[i - 1].children.filter((c) => c !== n);
    }
    return bookend(
      { frames: rec.frames(), model: m, code: TRIE_CODE.delete, ok: true },
      `Goal: delete "${word}". We unmark its last node, then remove nodes from the bottom up only while no other word uses them.`,
      `"${word}" deleted; shared prefixes used by other words were kept.`,
    );
  }
}
