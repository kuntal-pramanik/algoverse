import { TestBed } from '@angular/core/testing';
import { HUFFMAN_PRESETS } from '../../../data/mocks/greedy';
import { HUFFMAN_CODE, HuffmanEngine } from './huffman-engine';

/** Brute force: smallest Σ f·len over all prefix-free codes, via every merge order (tiny inputs). */
function bruteCost(freqs: number[]): number {
  if (freqs.length === 1) return 0;
  let best = Infinity;
  for (let i = 0; i < freqs.length; i++) {
    for (let j = i + 1; j < freqs.length; j++) {
      const s = freqs[i] + freqs[j];
      const rest = freqs.filter((_, k) => k !== i && k !== j);
      best = Math.min(best, s + bruteCost([...rest, s]));
    }
  }
  return best;
}

describe('HuffmanEngine', () => {
  let engine: HuffmanEngine;
  beforeEach(() => (engine = TestBed.inject(HuffmanEngine)));

  for (const preset of HUFFMAN_PRESETS) {
    it(`builds a prefix-free optimal code: ${preset.label}`, () => {
      const frames = engine.generate(preset.text);
      const last = frames.at(-1)!.state;
      const codes = last.codes.map((c) => c.code);
      // prefix-free
      for (const a of codes)
        for (const b of codes) if (a !== b) expect(b.startsWith(a)).toBe(false);
      // every char coded
      expect(last.codes.length).toBe(new Set(preset.text).size);
      // optimal weighted length
      expect(last.bits!.huffman).toBe(engine.cost(preset.text));
      frames.forEach((f) => expect(f.line!).toBeLessThan(HUFFMAN_CODE.length));
      // ids unique per frame (needed for animated merges)
      frames.forEach((f) =>
        expect(new Set(f.state.nodes.map((n) => n.id)).size).toBe(f.state.nodes.length),
      );
    });
  }

  it('matches a brute-force optimum on a small input', () => {
    const text = 'aaaabbbccd e';
    const freqs = engine.frequencies(text).map((f) => f.freq);
    expect(engine.generate(text).at(-1)!.state.bits!.huffman).toBe(bruteCost(freqs));
  });

  it('handles a single distinct character', () => {
    const last = engine.generate('zzzz').at(-1)!.state;
    expect(last.codes).toEqual([{ char: 'z', freq: 4, code: '0' }]);
    expect(last.bits!.huffman).toBe(4);
  });

  it('ends with a single tree', () => {
    const last = engine.generate('abracadabra').at(-1)!.state;
    expect(last.queue.length).toBe(1);
    expect(last.edges.length).toBe(last.nodes.length - 1);
  });
});
