import { Frame } from '../../shared/player/frame';
import { LegendItem } from '../../shared/visual/visual-state';
import { Scene } from '../../ui/scene-view/scene';
import { AlgorithmScenario, FieldValues, ScenarioExample, ScenarioField } from './scenario';

/** One finished run of an algorithm, ready to be raced against another. */
export interface LaneRun {
  readonly frames: readonly Frame<Scene>[];
  /** What the run cost, e.g. `[{ label: 'explored', value: 42 }]`. Smaller is better. */
  readonly costs: readonly { readonly label: string; readonly value: number }[];
}

export interface CompareSpec {
  readonly topicId: string;
  /** Finishes the sentence "Goal: …" on the first step. */
  readonly goal: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly initial: readonly [left: string, right: string];
  readonly fields: readonly ScenarioField[];
  readonly examples?: readonly ScenarioExample[];
  readonly legend: readonly LegendItem[];
  readonly help?: string;
  random(rand: () => number, values: FieldValues): FieldValues;
  run(id: string, values: FieldValues): LaneRun;
}

/**
 * Turns a spec into a scenario that plays two algorithms side by side on the same input. Both lanes
 * take one step at a time; a finished lane stays on its result.
 */
export function compareScenario(spec: CompareSpec): AlgorithmScenario {
  const lane = (id: 'left' | 'right', label: string, start: string): ScenarioField => ({
    id,
    label,
    kind: 'select',
    default: start,
    options: spec.options,
  });
  const name = (id: string) => spec.options.find((o) => o.id === id)?.label ?? id;
  return {
    kind: 'algorithm',
    topicId: spec.topicId,
    legend: spec.legend,
    examples: spec.examples,
    help: spec.help,
    predictable: false,
    fields: [
      lane('left', 'Lane A', spec.initial[0]),
      lane('right', 'Lane B', spec.initial[1]),
      ...spec.fields,
    ],
    code: () => [],
    random: spec.random,
    run: (values) => {
      const ids = [values['left'], values['right']];
      const names = ids.map(name);
      if (ids[0] === ids[1]) names[1] += ' (again)';
      const runs = ids.map((id) => spec.run(id, values));
      const ends = runs.map((r) => r.frames.length - 1);
      const total = Math.max(...ends);
      const first = runs[0].costs[0];
      const better =
        first.value === runs[1].costs[0].value ? -1 : first.value < runs[1].costs[0].value ? 0 : 1;

      const frames: Frame<Scene>[] = [];
      for (let t = 0; t <= total; t++) {
        const over = t === total;
        const lanes = runs.map((r, k) => {
          const i = Math.min(t, ends[k]);
          const done = t >= ends[k];
          return {
            title: names[k],
            note: r.frames[i].note,
            scene: r.frames[i].state,
            done,
            best: over && better === k,
            badge: done
              ? r.costs.map((c) => `${c.label} ${c.value}`).join(' · ')
              : `step ${i} of ${ends[k]}`,
          };
        });
        const finished = runs.flatMap((_, k) => (ends[k] === t && !over ? [k] : []));
        let note: string;
        if (t === 0)
          note = `Goal: ${spec.goal} ${names[0]} and ${names[1]} get exactly the same input and take one step at a time.`;
        else if (over) note = summary(names, runs, better);
        else if (finished.length)
          note = `${names[finished[0]]} is finished after ${t} steps. ${names[1 - finished[0]]} is still working.`;
        else {
          const going = lanes.filter((l) => !l.done);
          note =
            going.length === 1
              ? `Step ${t}: only ${going[0].title} is still working.`
              : `Step ${t}: compare the two explanations below – where do the algorithms act differently?`;
        }
        frames.push({
          state: { panels: [], lanes },
          note,
          line: -1,
          vars: Object.fromEntries(
            runs.flatMap((r, k) =>
              t >= ends[k]
                ? r.costs.map((c) => [`${names[k]}: ${c.label}`, c.value])
                : [[`${names[k]}: step`, t]],
            ),
          ),
        });
      }
      return frames;
    },
  };
}

function summary(names: readonly string[], runs: readonly LaneRun[], better: number): string {
  const facts = runs[0].costs
    .map((c, i) => `${c.label} ${c.value} vs ${runs[1].costs[i].value}`)
    .join(', ');
  if (better < 0)
    return `A draw on "${runs[0].costs[0].label}". ${names[0]} vs ${names[1]}: ${facts}.`;
  const [w, l] = [runs[better].costs[0], runs[1 - better].costs[0]];
  const ratio = l.value / Math.max(1, w.value);
  const by =
    ratio >= 1.5 ? `${ratio.toFixed(1)}× less` : `${Number((l.value - w.value).toFixed(2))} less`;
  return `${names[better]} does better here: ${w.label} ${w.value} instead of ${l.value} (${by}). ${names[0]} vs ${names[1]}: ${facts}. Another input can turn the result around.`;
}
