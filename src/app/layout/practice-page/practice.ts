import { Scene } from '../../ui/scene-view/scene';
import { FieldValues, ScenarioBase } from '../scenario-page/scenario';

export interface Attempt {
  readonly right: boolean;
  /** Why it is right, or a nudge in the right direction. */
  readonly note: string;
}

/** A task the learner solves step by step, by clicking a vertex or typing a value. */
export interface Exercise {
  view(): Scene;
  /** What to do next; null when everything is solved. */
  question(): string | null;
  /** Checks an answer (a vertex name or typed text) and, if right, moves on. */
  answer(given: string): Attempt;
  /** One right answer to the current question. */
  solution(): string;
  /** Said at the end. */
  summary(): string;
}

export interface PracticeScenario extends ScenarioBase {
  readonly kind: 'practice';
  /** `click`: choose a vertex in the drawing; `type`: fill in a value. */
  readonly answerBy: 'click' | 'type';
  create(values: FieldValues): Exercise;
  random(rand: () => number, values: FieldValues): FieldValues;
}
