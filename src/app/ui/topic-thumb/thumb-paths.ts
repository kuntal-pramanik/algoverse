import { randomInt, seededRandom } from '../../shared/random/seeded-random';
import { ThumbKind } from '../../shared/visual/thumb-kind';

/** SVG path data of a preview: plain lines, neutral shapes and highlighted shapes. */
export interface ThumbPaths {
  readonly lines: string;
  readonly base: string;
  readonly accent: string;
}

export const THUMB_W = 96;
export const THUMB_H = 44;

const n = (x: number) => Math.round(x * 10) / 10;
const rect = (x: number, y: number, w: number, h: number) =>
  `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
const dot = (x: number, y: number, r = 4) =>
  `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const line = (x: number, y: number, x2: number, y2: number) => `M${n(x)} ${n(y)}L${n(x2)} ${n(y2)}`;

/** Small number that depends on a text (the topic id), so every topic gets its own picture. */
export function seedOf(text: string): number {
  let h = 7;
  for (const c of text) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Draws one preview. Deterministic, so the prerendered page and the browser agree. */
export function thumbPaths(kind: ThumbKind, seed: number): ThumbPaths {
  const rand = seededRandom(seed);
  const int = (lo: number, hi: number) => randomInt(rand, lo, hi);
  const lines: string[] = [];
  const base: string[] = [];
  const accent: string[] = [];
  const put = (hot: boolean, shape: string) => (hot ? accent : base).push(shape);

  switch (kind) {
    case 'bars': {
      const count = int(9, 11);
      const w = 92 / count;
      const hot = [int(0, count - 1), int(0, count - 1)];
      for (let i = 0; i < count; i++) {
        const h = int(8, 40);
        put(hot.includes(i), rect(2 + i * w, 42 - h, w - 2.5, h));
      }
      break;
    }
    case 'cells': {
      const count = int(6, 8);
      const step = 93 / count;
      const y = int(8, 14);
      const from = int(0, count - 2);
      const to = from + int(0, 2);
      for (let i = 0; i < count; i++)
        put(i >= from && i <= to, rect(2 + i * step, y, step - 2.3, step - 2.3));
      for (const i of [from, int(0, count - 1)]) {
        const x = 2 + (i + 0.5) * step - 1.1;
        lines.push(line(x, y + step + 12, x, y + step + 2));
      }
      break;
    }
    case 'list': {
      const hot = int(0, 4);
      const y = int(16, 26);
      for (let i = 0; i < 5; i++) {
        put(i === hot, rect(2 + i * 19.5, y - 6, 12, 12));
        if (i < 4) lines.push(line(14 + i * 19.5, y, 21.5 + i * 19.5, y));
      }
      const side = hot > 2 ? -1 : 1;
      lines.push(`M${8 + hot * 19.5} ${y - 6}q${side * int(8, 18)} -12 ${side * int(22, 34)} 0`);
      break;
    }
    case 'stack': {
      const left = int(3, 5);
      const w = int(18, 27);
      for (let i = 0; i < left; i++) put(i === left - 1, rect(44 - w, 34 - i * 8, w, 6.5));
      for (let i = 0; i < 5 - int(1, 3); i++) put(false, rect(52, 34 - i * 8, w, 6.5));
      break;
    }
    case 'ring': {
      const count = int(7, 9);
      const hot = int(0, count - 1);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        put(
          i === hot || i === (hot + int(1, 3)) % count,
          dot(48 + 17 * Math.cos(a), 22 + 17 * Math.sin(a), 3.5),
        );
      }
      lines.push(dot(48, 22, 17));
      accent.push(dot(48, 22, int(1, 5)));
      break;
    }
    case 'tree': {
      const at = (level: number, i: number): [number, number] => [
        (THUMB_W / 2 ** (level + 1)) * (2 * i + 1),
        6 + level * 16,
      ];
      const way = int(0, 3);
      for (let level = 0; level < 3; level++)
        for (let i = 0; i < 2 ** level; i++) {
          if (level === 2 && i !== way && rand() < 0.25) continue;
          const [x, y] = [at(level, i)[0] + (level === 2 ? int(-3, 3) : 0), at(level, i)[1]];
          put(way >> (2 - level) === i, dot(x, y, 4.2));
          if (level) lines.push(line(...at(level - 1, i >> 1), x, y));
        }
      break;
    }
    case 'wide-tree': {
      const kids = int(3, 4);
      const hot = int(0, kids - 1);
      accent.push(rect(40, 3, 16, 7));
      for (let i = 0; i < kids; i++) {
        const x = (THUMB_W / kids) * (i + 0.5);
        lines.push(line(48, 10, x, 18));
        put(i === hot, rect(x - 7, 18, 14, 7));
        const leaves = int(1, 2);
        for (let k = 0; k < leaves; k++) {
          const lx = x + (leaves === 1 ? 0 : k ? 6 : -6);
          lines.push(line(x, 25, lx, 34));
          put(i === hot && k === 0, dot(lx, 36, 3.5));
        }
      }
      break;
    }
    case 'graph':
    case 'arrows': {
      const pts = [
        [8, int(14, 30)],
        [32, int(5, 12)],
        [34, int(32, 39)],
        [62, int(5, 14)],
        [64, int(31, 39)],
        [88, int(14, 30)],
      ] as [number, number][];
      const pairs = [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 4],
        [3, 5],
        [4, 5],
        [1, 4],
        [2, 3],
      ].filter((_, i) => i < 6 || rand() < 0.6);
      const hot = rand() < 0.5 ? [0, 1, 3, 5] : [0, 2, 4];
      for (const [a, b] of pairs) {
        lines.push(line(...pts[a], ...pts[b]));
        if (kind === 'graph') continue;
        // arrow head two thirds along the edge
        const [x, y] = [0, 1].map((k) => pts[a][k] + (pts[b][k] - pts[a][k]) * 0.66);
        const angle = Math.atan2(pts[b][1] - pts[a][1], pts[b][0] - pts[a][0]);
        for (const turn of [2.6, -2.6])
          lines.push(line(x, y, x + 5 * Math.cos(angle + turn), y + 5 * Math.sin(angle + turn)));
      }
      pts.forEach(([x, y], i) => put(hot.includes(i), dot(x, y, 4.2)));
      break;
    }
    case 'layers': {
      for (let level = 0; level < 3; level++) {
        const count = level === 2 ? 7 : int(2 + level, 3 + level * 2);
        const hot = int(0, count - 1);
        for (let i = 0; i < count; i++)
          put(i === hot, rect(3 + i * (92 / count), 4 + level * 14, 9, 8));
        lines.push(line(3, 8 + level * 14, 3 + (count - 1) * (92 / count), 8 + level * 14));
      }
      break;
    }
    case 'grid': {
      // a path that only goes right or down
      const path = new Set<string>();
      let [r, c] = [0, 0];
      while (c < 10 || r < 4) {
        path.add(`${r},${c}`);
        if (c === 10 || (r < 4 && rand() < 0.33)) r++;
        else c++;
      }
      path.add('4,10');
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 11; x++) {
          const on = path.has(`${y},${x}`);
          if (on || rand() < 0.6) put(on, rect(2 + x * 8.4, 2 + y * 8.4, 6.6, 6.6));
        }
      break;
    }
    case 'matrix': {
      const [hr, hc] = [int(1, 3), int(3, 8)];
      const filled = hr * 9 + hc;
      const from = [int(0, filled - 1), int(0, filled - 1)]; // cells the current one is built from
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 9; x++) {
          const shape = rect(3 + x * 10.2, 3 + y * 10, 8, 8);
          const i = y * 9 + x;
          if (i <= filled) put(i === filled || from.includes(i), shape);
          else lines.push(shape);
        }
      break;
    }
    case 'text': {
      const len = int(2, 4);
      const shift = int(0, 8 - len);
      const low = int(1, 4);
      for (let i = 0; i < 9; i++)
        put(i >= shift && i < shift + len, rect(3 + i * 10.2, 5, 8, 8 + (i % low) * 2));
      for (let i = 0; i < len; i++) accent.push(rect(3 + (shift + i) * 10.2, 26, 8, 11));
      break;
    }
    case 'plane':
    case 'hull': {
      const pts = Array.from({ length: 9 }, () => [int(8, 88), int(6, 38)] as [number, number]);
      if (kind === 'hull') {
        pts.length = 5;
        const ring = [
          [int(6, 14), int(14, 30)],
          [int(28, 40), int(3, 8)],
          [int(64, 78), int(4, 10)],
          [int(84, 91), int(22, 32)],
          [int(40, 60), int(37, 41)],
        ] as [number, number][];
        ring.forEach((p, i) => {
          lines.push(line(...p, ...ring[(i + 1) % ring.length]));
          accent.push(dot(...p, 3));
        });
        pts.forEach(([x, y]) => base.push(dot(22 + x * 0.55, 10 + y * 0.6, 2.6)));
      } else {
        lines.push(line(4, 40, 92, 40), line(4, 40, 4, 3));
        pts.forEach(([x, y], i) => put(i < 2, dot(x, y, 3)));
        lines.push(line(...pts[0], ...pts[1]));
      }
      break;
    }
    case 'lines': {
      for (let i = 0; i < 4; i++) {
        const [x, y] = [int(4, 34), 6 + i * 10];
        const [x2, y2] = [int(58, 92), int(5, 39)];
        lines.push(line(x, y, x2, y2));
        put(i === 1, dot(x, y, 2.8));
        put(i === 1, dot(x2, y2, 2.8));
      }
      break;
    }
    case 'spans': {
      let x = int(2, 10);
      for (let i = 0; i < 4; i++) {
        const w = int(14, 34);
        put(i % 2 === seed % 2, rect(Math.min(x, 94 - w), 3 + i * 10, w, 7));
        x += int(6, 22);
      }
      lines.push(line(2, 43, 94, 43));
      break;
    }
    case 'bits': {
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 8; x++) put(rand() < 0.4, rect(4 + x * 11.3, 7 + y * 17, 9, 12));
      break;
    }
    case 'buckets': {
      const hot = int(0, 4);
      for (let i = 0; i < 5; i++) {
        base.push(rect(4, 2 + i * 8.4, 10, 6.6));
        const chain = i === hot ? int(2, 3) : int(0, 3);
        for (let k = 0; k < chain; k++) {
          lines.push(line(14 + k * 19, 5.3 + i * 8.4, 22 + k * 19, 5.3 + i * 8.4));
          put(i === hot && k === chain - 1, rect(22 + k * 19, 2 + i * 8.4, 11, 6.6));
        }
      }
      break;
    }
    case 'curves': {
      lines.push(line(5, 40, 92, 40), line(5, 40, 5, 3));
      lines.push(
        `M5 40Q${int(50, 60)} 38 ${int(70, 80)} 4`,
        `M5 40L92 ${int(16, 24)}`,
        `M5 40Q${int(14, 22)} 30 92 ${int(28, 33)}`,
      );
      accent.push(dot(int(40, 52), int(20, 30), 3));
      break;
    }
    case 'wave': {
      lines.push('M2 14q6 -14 12 0t12 0t12 0t12 0t12 0t12 0t12 0');
      for (let i = 0; i < 9; i++) {
        const hot = i === int(1, 3);
        const h = hot ? 16 : int(2, 6);
        put(hot, rect(4 + i * 10, 42 - h, 6, h));
      }
      break;
    }
    case 'towers': {
      for (let t = 0; t < 3; t++) {
        const x = 18 + t * 30;
        const count = t === seed % 3 ? 3 : int(0, 2);
        lines.push(line(x, 6, x, 40));
        for (let i = 0; i < count; i++) {
          const w = 24 - i * 6 - int(0, 2);
          put(i === count - 1 && t === seed % 3, rect(x - w / 2, 34 - i * 8, w, 6));
        }
      }
      lines.push(line(3, 41, 93, 41));
      break;
    }
    case 'board': {
      const hot = new Set([int(0, 4), 5 + int(0, 4), 10 + int(0, 4), 15 + int(0, 4)]);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 5; x++) {
          const shape = rect(22 + x * 10.4, 2 + y * 10.2, 9, 9);
          if (hot.has(y * 5 + x)) accent.push(shape);
          else if ((x + y) % 2) base.push(shape);
          else lines.push(shape);
        }
      break;
    }
  }
  return { lines: lines.join(''), base: base.join(''), accent: accent.join('') };
}
