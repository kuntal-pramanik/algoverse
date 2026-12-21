import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { JOB_PRESETS } from '../../../../data/mocks/greedy';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { InputPanel } from '../../components/input-panel/input-panel';
import { JOBS_CODE } from '../../services/jobs-engine';
import { JobsStore } from '../../state/jobs-store';

@Component({
  selector: 'job-sequencing-page',
  imports: [VisualizerTemplate, InputPanel, ArrayCells],
  providers: [JobsStore],
  templateUrl: './job-sequencing.html',
  styleUrl: './job-sequencing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobSequencingPage {
  protected readonly store = inject(JobsStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  protected readonly code = JOBS_CODE;
  protected readonly presets = JOB_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'active', label: 'Current job' },
    { state: 'compare', label: 'Free slot found' },
    { state: 'removed', label: 'Slot taken / rejected' },
    { state: 'found', label: 'Scheduled' },
  ];
}
