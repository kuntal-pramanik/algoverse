import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { Frame } from '../../../../shared/player/frame';
import { parseNumberList } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { BarChart } from '../../../../ui/bar-chart/bar-chart';
import { Select, SelectOption } from '../../../../ui/select/select';
import { SortInput } from '../../components/sort-input/sort-input';
import { SANDBOX_EXAMPLES } from '../../services/sandbox-exec';
import { SANDBOX_TIMEOUT_MS } from '../../services/sandbox-runner';
import { sortTone } from '../../services/sort-tone';
import {
  MAX_SANDBOX_CODE,
  MAX_SANDBOX_SIZE,
  MIN_SANDBOX_SIZE,
  SandboxStore,
} from '../../state/sandbox-store';

@Component({
  selector: 'sort-sandbox-page',
  imports: [VisualizerTemplate, BarChart, Select, SortInput],
  providers: [SandboxStore],
  templateUrl: './sort-sandbox.html',
  styleUrl: './sort-sandbox.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortSandboxPage {
  protected readonly store = inject(SandboxStore);

  /** Query params from a shared link: the numbers and the code. */
  readonly values = input<string | undefined>(undefined);
  readonly code = input<string | undefined>(undefined);

  protected readonly minSize = MIN_SANDBOX_SIZE;
  protected readonly maxSize = MAX_SANDBOX_SIZE;
  protected readonly maxCode = MAX_SANDBOX_CODE;
  protected readonly timeoutSeconds = SANDBOX_TIMEOUT_MS / 1000;
  protected readonly examples: SelectOption<string>[] = SANDBOX_EXAMPLES.map((e) => ({
    value: e.id,
    label: e.label,
  }));
  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'compare(i, j)' },
    { state: 'swap', label: 'swap(i, j)' },
    { state: 'sorted', label: 'Sorted' },
    { state: 'removed', label: 'Still out of order' },
  ];

  /** Example whose code is currently in the editor (if unchanged). */
  protected readonly example = computed(
    () => SANDBOX_EXAMPLES.find((e) => e.code === this.store.code())?.id,
  );
  protected readonly share = computed(() => ({
    values: this.store.input().join(','),
    code: this.store.code(),
  }));
  protected readonly tone = (frame: Frame<unknown>) => sortTone(frame, this.store.max());

  constructor() {
    let shared = false;
    effect(() => {
      const code = this.code();
      const values = this.values();
      untracked(() => {
        if (code) this.store.setCode(code);
        const nums = values ? parseNumberList(values, MAX_SANDBOX_SIZE) : [];
        if (nums.length >= 2) {
          shared = true;
          this.store.setCustom(nums); // runs the code
        } else if (code) {
          shared = true;
          void this.store.run();
        }
      });
    });
    // the worker only exists in the browser: run the starting example once the page is shown
    afterNextRender(() => {
      if (!shared) void this.store.run();
    });
  }

  protected onExample(id: string | undefined): void {
    const ex = SANDBOX_EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    this.store.setCode(ex.code);
    void this.store.run();
  }

  protected onCode(event: Event): void {
    this.store.setCode((event.target as HTMLTextAreaElement).value);
  }

  /** Tab inserts two spaces; Ctrl/Cmd + Enter runs. */
  protected onEditorKey(event: KeyboardEvent): void {
    const area = event.target as HTMLTextAreaElement;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void this.store.run();
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      const { selectionStart: a, selectionEnd: b, value } = area;
      area.value = value.slice(0, a) + '  ' + value.slice(b);
      area.selectionStart = area.selectionEnd = a + 2;
      this.store.setCode(area.value);
    }
  }
}
