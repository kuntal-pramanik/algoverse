import { Injectable, inject } from '@angular/core';
import { ACTIVITY_PRESETS } from '../../../data/mocks/greedy';
import { Activity, ActivityState } from '../models/greedy';
import { parseActivities } from '../services/greedy-parse';
import { ActivityEngine } from '../services/activity-engine';
import { PlaybackStore } from './playback-store';

/** Page-scoped state for the activity visualizer. */
@Injectable()
export class ActivityStore extends PlaybackStore<Activity[], ActivityState> {
  constructor() {
    const engine = inject(ActivityEngine);
    super({
      text: ACTIVITY_PRESETS[0].text,
      parse: (text) => parseActivities(text),
      generate: (input) => engine.generate(input),
      initial: (input) => engine.initial(input),
    });
  }
}
