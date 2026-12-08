import { Injectable, inject } from '@angular/core';
import { KNAPSACK_PRESETS } from '../../../data/mocks/greedy';
import { KnapsackInput, KnapsackState } from '../models/greedy';
import { parseKnapsack } from '../services/greedy-parse';
import { KnapsackEngine } from '../services/knapsack-engine';
import { PlaybackStore } from './playback-store';

/** Page-scoped state for the knapsack visualizer. */
@Injectable()
export class KnapsackStore extends PlaybackStore<KnapsackInput, KnapsackState> {
  constructor() {
    const engine = inject(KnapsackEngine);
    super({
      text: KNAPSACK_PRESETS[0].text,
      number: KNAPSACK_PRESETS[0].number,
      parse: (text, num) => parseKnapsack(text, num),
      generate: (input) => engine.generate(input),
      initial: (input) => engine.initial(input),
    });
  }
}
