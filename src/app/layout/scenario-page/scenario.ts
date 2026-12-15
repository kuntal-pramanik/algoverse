import { Frame } from '../../shared/player/frame';
import { LegendItem } from '../../shared/visual/visual-state';
import { Scene } from '../../ui/scene-view/scene';

export type FieldValues = Readonly<Record<string, string>>;

export interface ScenarioField {
  readonly id: string;
  readonly label: string;
  /** `choice` renders a switcher above the canvas; the others are inputs in the form. */
  readonly kind: 'text' | 'number' | 'choice';
  readonly default: string;
  readonly placeholder?: string;
  readonly min?: number;
  readonly max?: number;
  readonly options?: readonly { readonly id: string; readonly label: string }[];
}

export interface ScenarioExample {
  readonly label: string;
  readonly values: FieldValues;
}

interface ScenarioBase {
  /** Catalog topic id. */
  readonly topicId: string;
  readonly legend: readonly LegendItem[];
  readonly fields: readonly ScenarioField[];
  /** Ready-made inputs; the fields' defaults are always offered as "Example". */
  readonly examples?: readonly ScenarioExample[];
  readonly help?: string;
}

/** An algorithm that runs once on the form values. `run` throws `InputError` on bad input. */
export interface AlgorithmScenario extends ScenarioBase {
  readonly kind: 'algorithm';
  code(values: FieldValues): readonly string[];
  run(values: FieldValues): Frame<Scene>[];
  random(rand: () => number, values: FieldValues): FieldValues;
}

export interface ScenarioOp {
  readonly id: string;
  readonly label: string;
  /** The operation uses the text in the value box. */
  readonly needsValue?: boolean;
  /** Only looks at the structure, so a shared link may drop it. */
  readonly read?: boolean;
}

/** A live data structure; operations change it and return the frames to play. */
export interface Machine {
  view(): Scene;
  /** Runs one operation; throws `InputError` (leaving the structure unchanged) on bad input. */
  op(id: string, value: string): Frame<Scene>[];
}

/** A data structure the learner operates with buttons; `fields` are its settings. */
export interface StructureScenario extends ScenarioBase {
  readonly kind: 'structure';
  readonly ops: readonly ScenarioOp[];
  readonly valueLabel: string;
  readonly valuePlaceholder: string;
  /** Pseudocode per operation id. */
  readonly code: Readonly<Record<string, readonly string[]>>;
  /** Operations run when the page opens; the last one is played. */
  readonly initial: readonly (readonly [op: string, value: string])[];
  create(values: FieldValues): Machine;
  /** A random value for the value box. */
  randomValue(rand: () => number): string;
}

export type Scenario = AlgorithmScenario | StructureScenario;

export const defaultsOf = (s: Scenario): FieldValues =>
  Object.fromEntries(s.fields.map((f) => [f.id, f.default]));
