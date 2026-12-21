/** One picture of the animation: RGBA pixels and how long it stays. */
export interface GifFrame {
  readonly pixels: Uint8ClampedArray;
  readonly delayMs: number;
}

/**
 * Minimal animated GIF encoder. Colours are reduced to at most 255 for the whole run: the most
 * common ones exactly, the others by similarity. Unchanged pixels of the previous frame are left
 * transparent, so long runs stay small.
 */
export class GifEncoder {
  private readonly bytes: number[] = [];
  private readonly palette: number[];
  private readonly nearest = new Map<number, number>();
  private previous: Uint8Array | null = null;

  /** @param samples frames used to choose the colours (a few spread over the run are enough) */
  constructor(
    private readonly width: number,
    private readonly height: number,
    samples: readonly Uint8ClampedArray[],
  ) {
    this.palette = choosePalette(samples);
    this.text('GIF89a');
    this.word(width);
    this.word(height);
    this.bytes.push(0xf7, 0, 0); // 256 global colours
    for (let i = 0; i < 256; i++) {
      const c = this.palette[i] ?? 0;
      this.bytes.push((c >> 16) & 255, (c >> 8) & 255, c & 255);
    }
    this.bytes.push(0x21, 0xff, 11);
    this.text('NETSCAPE2.0');
    this.bytes.push(3, 1, 0, 0, 0); // repeat forever
  }

  add(frame: GifFrame): void {
    const n = this.width * this.height;
    const now = new Uint8Array(n);
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const { pixels } = frame;
      const c = this.index(pixels[p], pixels[p + 1], pixels[p + 2]);
      now[i] = c;
      out[i] = this.previous?.[i] === c ? TRANSPARENT : c;
    }
    this.previous = now;
    const delay = Math.max(2, Math.round(frame.delayMs / 10));
    this.bytes.push(0x21, 0xf9, 4, 0x05, delay & 255, delay >> 8, TRANSPARENT, 0);
    this.bytes.push(0x2c, 0, 0, 0, 0);
    this.word(this.width);
    this.word(this.height);
    this.bytes.push(0, 8);
    const data = lzw(out);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      this.bytes.push(block.length);
      for (const b of block) this.bytes.push(b);
    }
    this.bytes.push(0);
  }

  finish(): Uint8Array<ArrayBuffer> {
    this.bytes.push(0x3b);
    return Uint8Array.from(this.bytes);
  }

  private index(r: number, g: number, b: number): number {
    const key = (r << 16) | (g << 8) | b;
    const known = this.nearest.get(key);
    if (known !== undefined) return known;
    let best = 0;
    let distance = Infinity;
    this.palette.forEach((c, i) => {
      const d = ((c >> 16) - r) ** 2 + (((c >> 8) & 255) - g) ** 2 + ((c & 255) - b) ** 2;
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    this.nearest.set(key, best);
    return best;
  }

  private text(s: string): void {
    for (const c of s) this.bytes.push(c.charCodeAt(0));
  }
  private word(n: number): void {
    this.bytes.push(n & 255, n >> 8);
  }
}

/** Palette entry kept free for "same as before". */
const TRANSPARENT = 255;

/** Palette entries given to exact colours, so flat areas such as the background keep their tone. */
const EXACT = 64;

function choosePalette(samples: readonly Uint8ClampedArray[]): number[] {
  const exact = new Map<number, number>();
  for (const px of samples)
    for (let i = 0; i < px.length; i += 4) {
      const c = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
      exact.set(c, (exact.get(c) ?? 0) + 1);
    }
  const common = [...exact].sort((a, b) => b[1] - a[1]);
  // the rest in groups of similar colours: how many pixels, and their average colour
  const buckets = new Map<number, [count: number, r: number, g: number, b: number]>();
  for (const [c, count] of common.slice(EXACT)) {
    const [r, g, b] = [c >> 16, (c >> 8) & 255, c & 255];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const sum = buckets.get(key) ?? [0, 0, 0, 0];
    buckets.set(key, [sum[0] + count, sum[1] + r * count, sum[2] + g * count, sum[3] + b * count]);
  }
  const similar = [...buckets.values()]
    .sort((a, b) => b[0] - a[0])
    .map(
      ([n, r, g, b]) => (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n),
    );
  return [...common.slice(0, EXACT).map(([c]) => c), ...similar].slice(0, TRANSPARENT);
}

/** GIF flavour of LZW with 8-bit symbols. */
export function lzw(pixels: Uint8Array): number[] {
  const CLEAR = 256;
  const END = 257;
  const out: number[] = [];
  let buffer = 0;
  let filled = 0;
  let size = 9;
  let next = END + 1;
  let codes = new Map<number, number>();
  const emit = (code: number): void => {
    buffer |= code << filled;
    filled += size;
    while (filled >= 8) {
      out.push(buffer & 255);
      buffer >>>= 8;
      filled -= 8;
    }
  };
  emit(CLEAR);
  let current = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = current * 256 + pixels[i];
    const known = codes.get(key);
    if (known !== undefined) {
      current = known;
      continue;
    }
    emit(current);
    if (next === 4096) {
      emit(CLEAR);
      codes = new Map();
      next = END + 1;
      size = 9;
    } else {
      if (next === 1 << size) size++;
      codes.set(key, next++);
    }
    current = pixels[i];
  }
  emit(current);
  emit(END);
  if (filled) out.push(buffer & 255);
  return out;
}
