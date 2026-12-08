import { Injectable, inject } from '@angular/core';
import { JOB_PRESETS } from '../../../data/mocks/greedy';
import { Job, JobState } from '../models/greedy';
import { parseJobs } from '../services/greedy-parse';
import { JobsEngine } from '../services/jobs-engine';
import { PlaybackStore } from './playback-store';

/** Page-scoped state for the jobs visualizer. */
@Injectable()
export class JobsStore extends PlaybackStore<Job[], JobState> {
  constructor() {
    const engine = inject(JobsEngine);
    super({
      text: JOB_PRESETS[0].text,
      parse: (text) => parseJobs(text),
      generate: (input) => engine.generate(input),
      initial: (input) => engine.initial(input),
    });
  }
}
