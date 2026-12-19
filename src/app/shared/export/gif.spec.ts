import { randomInt, seededRandom } from '../random/seeded-random';
import { GifEncoder, lzw } from './gif';

/** Reference decoder for the encoder's LZW output. */
function unlzw(data: readonly number[]): number[] {
  const out: number[] = [];
  let buffer = 0;
  let filled = 0;
  let at = 0;
  let size = 9;
  let table: number[][] = [];
  let previous: number[] | null = null;
  const reset = () => {
    table = Array.from({ length: 258 }, (_, i) => [i]);
    size = 9;
    previous = null;
  };
  for (;;) {
    while (filled < size) {
      buffer |= data[at++] << filled;
      filled += 8;
    }
    const code = buffer & ((1 << size) - 1);
    buffer >>>= size;
    filled -= size;
    if (code === 256) {
      reset();
      continue;
    }
    if (code === 257) return out;
    const entry: number[] = table[code] ?? [...previous!, previous![0]];
    out.push(...entry);
    if (previous && table.length < 4096) table.push([...(previous as number[]), entry[0]]);
    if (table.length === 1 << size && size < 12) size++;
    previous = entry;
  }
}

describe('GIF encoder', () => {
  it('LZW survives a round trip for flat, noisy and long data', () => {
    const rand = seededRandom(1);
    for (const [length, colours] of [
      [1, 1],
      [300, 1],
      [5000, 3],
      [40000, 250],
    ]) {
      const px = Uint8Array.from({ length }, () => randomInt(rand, 0, colours - 1));
      expect(unlzw(lzw(px))).toEqual([...px]);
    }
  });

  it('writes a valid file with one block per frame', () => {
    const solid = (r: number, g: number, b: number) =>
      Uint8ClampedArray.from({ length: 4 * 4 * 2 }, (_, i) => [r, g, b, 255][i % 4]);
    const red = solid(255, 0, 0);
    const blue = solid(0, 0, 255);
    const gif = new GifEncoder(4, 2, [red, blue]);
    gif.add({ pixels: red, delayMs: 500 });
    gif.add({ pixels: blue, delayMs: 500 });
    const bytes = gif.finish();
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a');
    expect([...bytes.slice(6, 10)]).toEqual([4, 0, 2, 0]);
    expect(bytes.at(-1)).toBe(0x3b);
    const palette = [...bytes.slice(13, 19)];
    expect(palette.join()).toMatch(/255,0,0,0,0,255|0,0,255,255,0,0/);
    let images = 0;
    // walk the blocks after header, colours and the repeat extension
    for (let i = 13 + 768 + 19; bytes[i] !== 0x3b;) {
      if (bytes[i] === 0x21) {
        expect(bytes[i + 4]).toBe(50);
        i += 8;
      } else {
        images++;
        i += 11;
        while (bytes[i]) i += bytes[i] + 1;
        i++;
      }
    }
    expect(images).toBe(2);
  });
});
