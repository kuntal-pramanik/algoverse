import { Frame } from '../../../shared/player/frame';
import { BNode, TreeState } from '../models/tree';

/** Shared checks for tree engine specs (framework-free so the app build type-checks it). */
export function isBst(n: BNode | null, lo = -Infinity, hi = Infinity): boolean {
  if (!n) return true;
  return n.key > lo && n.key < hi && isBst(n.left, lo, n.key) && isBst(n.right, n.key, hi);
}

/** Returns a list of problems with a frame list (empty = valid). */
export function frameProblems(frames: readonly Frame<TreeState>[], codeLines: number): string[] {
  const out: string[] = [];
  if (frames.length < 2) out.push('fewer than 2 frames');
  if (!/Goal/.test(frames[0]?.note ?? '')) out.push('missing intro frame');
  frames.forEach((f, i) => {
    if (!f.note.trim()) out.push(`frame ${i}: empty note`);
    if ((f.line ?? -1) >= codeLines) out.push(`frame ${i}: line ${f.line} out of range`);
    if (new Set(f.state.nodes.map((n) => n.id)).size !== f.state.nodes.length)
      out.push(`frame ${i}: duplicate node ids`);
  });
  return out;
}

export function expectValidFrames(frames: readonly Frame<TreeState>[], codeLines: number): void {
  const problems = frameProblems(frames, codeLines);
  if (problems.length) throw new Error(problems.join('; '));
}
