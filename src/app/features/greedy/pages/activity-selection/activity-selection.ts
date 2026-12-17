import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ACTIVITY_PRESETS } from '../../../../data/mocks/greedy';
import { restoreShared } from '../../../../core/services/share-link';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ActivityTimeline } from '../../components/activity-timeline/activity-timeline';
import { InputPanel } from '../../components/input-panel/input-panel';
import { ACTIVITY_CODE } from '../../services/activity-engine';
import { ActivityStore } from '../../state/activity-store';

@Component({
  selector: 'activity-selection-page',
  imports: [VisualizerTemplate, InputPanel, ActivityTimeline],
  providers: [ActivityStore],
  templateUrl: './activity-selection.html',
  styleUrl: './activity-selection.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivitySelectionPage {
  protected readonly store = inject(ActivityStore);

  constructor() {
    restoreShared((p) => this.store.restore(p));
  }

  protected readonly code = ACTIVITY_CODE;
  protected readonly presets = ACTIVITY_PRESETS;
  protected readonly legend: LegendItem[] = [
    { state: 'compare', label: 'Checking' },
    { state: 'found', label: 'Selected' },
    { state: 'removed', label: 'Overlaps → skipped' },
  ];
}
