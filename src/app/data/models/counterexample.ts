/**
 * A ready-made input that makes an algorithm fail or hit its worst case, with the reason.
 * Only the fields the topic's page understands are set.
 */
export interface CounterexampleDto {
  readonly topicId: string;
  /** Short name of the trap, e.g. "Already-sorted input". */
  readonly title: string;
  /** What goes wrong and why – shown before the learner loads it. */
  readonly why: string;
  /** Numbers to load (sorting, searching). */
  readonly values?: readonly number[];
  /** Search target. */
  readonly target?: number;
  /** Text input (coin list, edge list…). */
  readonly text?: string;
  /** Numeric companion of `text` (e.g. the amount to pay). */
  readonly amount?: number;
}
