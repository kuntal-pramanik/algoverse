import { Injectable, inject } from '@angular/core';
import { COIN_PRESETS } from '../../../data/mocks/greedy';
import { CoinInput, CoinState } from '../models/greedy';
import { parseCoins } from '../services/greedy-parse';
import { CoinEngine } from '../services/coin-engine';
import { PlaybackStore } from './playback-store';

/** Page-scoped state for the coin visualizer. */
@Injectable()
export class CoinStore extends PlaybackStore<CoinInput, CoinState> {
  constructor() {
    const engine = inject(CoinEngine);
    super({
      text: COIN_PRESETS[0].text,
      number: COIN_PRESETS[0].number,
      parse: (text, num) => parseCoins(text, num),
      generate: (input) => engine.generate(input),
      initial: (input) => engine.initial(input),
    });
  }
}
