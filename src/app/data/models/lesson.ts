/** Beginner-friendly explanation shown in the "Learn" panel of a topic. */
export interface LessonDto {
  readonly topicId: string;
  /** 2–3 plain-English sentences: what it is and what problem it solves. */
  readonly concept: string;
  /** A real-world analogy. */
  readonly analogy: string;
  /** How it works, 3–6 short ordered steps. */
  readonly steps: readonly string[];
  /** Tiny worked example with concrete numbers. */
  readonly example: string;
  readonly whenToUse: readonly string[];
  readonly pitfalls: readonly string[];
}
