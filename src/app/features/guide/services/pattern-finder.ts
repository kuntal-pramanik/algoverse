import { PatternDto } from '../../../data/models/pattern';

export interface PatternHit {
  readonly pattern: PatternDto;
  /** Share of the best hit, 0 … 1. */
  readonly strength: number;
  /** Words of the description that pointed here. */
  readonly because: readonly string[];
}

/**
 * Ranks patterns for a problem described in everyday words. Every known word or phrase that occurs
 * at the beginning of a word of the text adds its weight; hits far below the best one are dropped.
 */
export function findPatterns(text: string, patterns: readonly PatternDto[], max = 5): PatternHit[] {
  const clean = ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, ' ')
    .trim()} `;
  const hits = patterns
    .map((pattern) => {
      const because = Object.keys(pattern.words).filter((w) => clean.includes(' ' + w));
      return { pattern, because, score: because.reduce((s, w) => s + pattern.words[w], 0) };
    })
    .filter((h) => h.score > 1)
    .sort((a, b) => b.score - a.score);
  const best = hits[0]?.score ?? 1;
  return hits
    .filter((h) => h.score >= best * 0.4)
    .slice(0, max)
    .map(({ pattern, because, score }) => ({ pattern, because, strength: score / best }));
}
