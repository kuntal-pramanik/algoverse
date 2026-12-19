import { Frame } from '../../shared/player/frame';
import { LabInput, LabResult } from '../../shared/sandbox/lab-exec';
import { Scene, SceneTracer } from '../../ui/scene-view/scene';
import { FieldValues, ScenarioBase } from '../scenario-page/scenario';

export interface Starter {
  readonly id: string;
  readonly label: string;
  readonly code: string;
  /** Field values this code is written for (e.g. the task). */
  readonly values?: FieldValues;
}

/** A task the learner solves by writing one JavaScript function. */
export interface SandboxScenario extends ScenarioBase {
  readonly kind: 'sandbox';
  readonly starters: readonly Starter[];
  /** Explains the tools, as short sentences with the call in front. */
  readonly tools: readonly { readonly call: string; readonly text: string }[];
  signature(values: FieldValues): string;
  /** Validates the form and returns what the code gets. Throws `InputError`. */
  prepare(values: FieldValues): LabInput;
  /** Turns the recorded calls into an animation that ends with a verdict. */
  frames(values: FieldValues, result: LabResult): Frame<Scene>[];
  random(rand: () => number, values: FieldValues): FieldValues;
}

/** Last step when the code failed or was stopped; null when it ran to its end. */
export function endedEarly(t: SceneTracer, result: LabResult): Frame<Scene>[] | null {
  if (result.error) {
    const error = /[.!?]$/.test(result.error) ? result.error : `${result.error}.`;
    return t.finish(
      `Your code stopped: ${error} The animation shows the ${result.ops.length} calls it made before that.`,
    );
  }
  if (result.truncated)
    return t.finish(
      `Stopped after ${result.ops.length} calls so the animation stays watchable. Is there a loop that never ends?`,
    );
  return null;
}
