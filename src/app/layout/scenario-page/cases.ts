import { Frame } from '../../shared/player/frame';
import { LegendItem } from '../../shared/visual/visual-state';
import { Scene } from '../../ui/scene-view/scene';
import { LaneRun } from './compare';
import { AlgorithmScenario, FieldValues, ScenarioExample, ScenarioField } from './scenario';

/** One shape of input, e.g. "already sorted". */
export interface InputCase {
  readonly id: string;
  readonly label: string;
}

export interface CasesSpec {
  readonly topicId: string;
  /** Finishes the sentence "Goal: …" on the first step. */
  readonly goal: string;
  /** The algorithms to choose from (a list above the canvas). */
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly initial: string;
  /** Two to four input shapes, one lane each, in the order shown. */
  readonly cases: readonly InputCase[];
  readonly fields: readonly ScenarioField[];
  readonly examples?: readonly ScenarioExample[];
  readonly legend: readonly LegendItem[];
  readonly help?: string;
  random(rand: () => number, values: FieldValues): FieldValues;
  /** Runs algorithm `id` on the input of shape `caseId`; `costs[0]` decides best and worst. */
  run(id: string, caseId: string, values: FieldValues): LaneRun;
}

/**
 * Turns a spec into a scenario that plays one algorithm on several shapes of the same input side
 * by side – best, average and worst case made visible. All lanes take one step at a time; a
 * finished lane stays on its result, and the last step names the cheapest and the dearest case.
 */
export function casesScenario(spec: CasesSpec): AlgorithmScenario {
  const name = (id: string) => spec.options.find((o) => o.id === id)?.label ?? id;
  return {
    kind: 'algorithm',
    topicId: spec.topicId,
    legend: spec.legend,
    examples: spec.examples,
    help: spec.help,
    predictable: false,
    fields: [
      {
        id: 'algo',
        label: 'Algorithm',
        kind: 'select',
        default: spec.initial,
        options: spec.options,
      },
      ...spec.fields,
    ],
    code: () => [],
    random: spec.random,
    run: (values) => {
      const algo = name(values['algo']);
      const runs = spec.cases.map((c) => spec.run(values['algo'], c.id, values));
      const ends = runs.map((r) => r.frames.length - 1);
      const total = Math.max(...ends);
      const cost = runs.map((r) => r.costs[0].value);
      const [lo, hi] = [Math.min(...cost), Math.max(...cost)];
      const label = runs[0].costs[0].label;

      const frames: Frame<Scene>[] = [];
      for (let t = 0; t <= total; t++) {
        const over = t === total;
        const lanes = runs.map((r, k) => {
          const i = Math.min(t, ends[k]);
          const done = t >= ends[k];
          return {
            title: spec.cases[k].label,
            note: r.frames[i].note,
            scene: r.frames[i].state,
            done,
            best: over && lo < hi && cost[k] === lo,
            worst: over && lo < hi && cost[k] === hi,
            badge: done
              ? r.costs.map((c) => `${c.label} ${c.value}`).join(' · ')
              : `step ${i} of ${ends[k]}`,
          };
        });
        const finished = spec.cases.filter((_, k) => ends[k] === t && !over);
        let note: string;
        if (t === 0)
          note = `Goal: ${spec.goal} ${algo} gets the same values in ${spec.cases.length} different orders: ${spec.cases.map((c) => c.label.toLowerCase()).join(', ')}. Every lane takes one step at a time.`;
        else if (over) note = summary(algo, spec.cases, runs, label, lo, hi);
        else if (finished.length)
          note = `${finished.map((c) => c.label).join(' and ')} ${finished.length > 1 ? 'are' : 'is'} finished after ${t} steps – that order is easy for ${algo}.`;
        else
          note = `Step ${t}: the same algorithm, only the order differs – which lane falls behind?`;
        frames.push({
          state: { panels: [], lanes },
          note,
          line: -1,
          vars: Object.fromEntries(
            runs.map((r, k) => [
              `${spec.cases[k].label}: ${t >= ends[k] ? label : 'step'}`,
              t >= ends[k] ? r.costs[0].value : t,
            ]),
          ),
        });
      }
      return frames;
    },
  };
}

function summary(
  algo: string,
  cases: readonly InputCase[],
  runs: readonly LaneRun[],
  label: string,
  lo: number,
  hi: number,
): string {
  const facts = cases.map((c, k) => `${c.label} ${runs[k].costs[0].value}`).join(', ');
  if (lo === hi)
    return `${algo} does the same work (${label} ${lo}) on every order: ${facts}. Its best and worst case are the same.`;
  const best = cases.filter((_, k) => runs[k].costs[0].value === lo).map((c) => c.label);
  const worst = cases.filter((_, k) => runs[k].costs[0].value === hi).map((c) => c.label);
  const ratio = hi / Math.max(1, lo);
  const gap = ratio >= 1.5 ? `${ratio.toFixed(1)}× as much` : `${hi - lo} more`;
  return `${label} for ${algo}: ${facts}. ${best.join(' and ')} is the best case here, ${worst.join(' and ')} the worst – ${gap} work for the same values. Big-O best and worst case describe exactly this gap.`;
}
