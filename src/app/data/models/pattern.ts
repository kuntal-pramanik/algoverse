/** A recurring kind of problem and the technique that solves it. */
export interface PatternDto {
  readonly id: string;
  readonly title: string;
  /** How such a problem is usually worded. */
  readonly sounds: string;
  /** The idea in one or two sentences. */
  readonly idea: string;
  /** Typical running time compared with trying everything. */
  readonly cost: string;
  /** What gives the pattern away. */
  readonly signs: readonly string[];
  /** Words and phrases in a problem text that point here; the number is their weight. */
  readonly words: Readonly<Record<string, number>>;
  /** Catalog topic ids, best first. */
  readonly topics: readonly string[];
}
