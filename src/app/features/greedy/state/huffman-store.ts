import { Injectable, inject } from '@angular/core';
import { HUFFMAN_PRESETS } from '../../../data/mocks/greedy';
import { HuffmanState } from '../models/greedy';
import { parseHuffmanText } from '../services/greedy-parse';
import { HuffmanEngine } from '../services/huffman-engine';
import { PlaybackStore } from './playback-store';

/** Page-scoped state for the huffman visualizer. */
@Injectable()
export class HuffmanStore extends PlaybackStore<string, HuffmanState> {
  constructor() {
    const engine = inject(HuffmanEngine);
    super({
      text: HUFFMAN_PRESETS[0].text,
      parse: (text) => parseHuffmanText(text),
      generate: (input) => engine.generate(input),
      initial: (input) => engine.initial(input),
    });
  }
}
