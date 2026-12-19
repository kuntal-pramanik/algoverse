import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { ScenePanel, SceneTracer, cellsPanel, matrixPanel } from '../../../ui/scene-view/scene';

const CODE = [
  'turn the text into bytes (UTF-8)',
  'pad: add the byte 0x80, then zeros, then the length in bits as 8 bytes → a 64-byte block',
  'W[0..15] = the block as 16 words; W[t] = σ1(W[t−2]) + W[t−7] + σ0(W[t−15]) + W[t−16]',
  'a..h = H0..H7 (fractional parts of the square roots of the first 8 primes)',
  'round t: T1 = h + Σ1(e) + Ch(e, f, g) + K[t] + W[t];  T2 = Σ0(a) + Maj(a, b, c)',
  '         h = g, g = f, f = e, e = d + T1, d = c, c = b, b = a, a = T1 + T2',
  'H[i] = H[i] + a..h; the hash is H0 … H7 written in hex',
];

/** Fractional parts of the cube roots of the first 64 primes. */
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H0 = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
/** One block holds 64 bytes; 9 go to the 0x80 byte and the length. */
const MAX_BYTES = 55;

const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;
const hex = (x: number) => (x >>> 0).toString(16).padStart(8, '0');
const add = (...xs: number[]) => xs.reduce((s, x) => (s + x) >>> 0, 0);
const bigSigma0 = (a: number) => (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
const bigSigma1 = (e: number) => (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
const smallSigma0 = (x: number) => (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
const smallSigma1 = (x: number) => (rotr(x, 17) ^ rotr(x, 19) ^ (x >>> 10)) >>> 0;
const ch = (e: number, f: number, g: number) => ((e & f) ^ (~e & g)) >>> 0;
const maj = (a: number, b: number, c: number) => ((a & b) ^ (a & c) ^ (b & c)) >>> 0;

/** Pads a message of any length into 64-byte blocks. */
function pad(bytes: Uint8Array): number[] {
  const len = bytes.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const out = new Array<number>(total).fill(0);
  bytes.forEach((b, i) => (out[i] = b));
  out[len] = 0x80;
  const bits = len * 8;
  for (let i = 0; i < 8; i++) out[total - 1 - i] = Math.floor(bits / 2 ** (8 * i)) % 256;
  return out;
}

function schedule(block: readonly number[]): number[] {
  const w: number[] = [];
  for (let t = 0; t < 16; t++)
    w.push(
      ((block[4 * t] << 24) |
        (block[4 * t + 1] << 16) |
        (block[4 * t + 2] << 8) |
        block[4 * t + 3]) >>>
        0,
    );
  for (let t = 16; t < 64; t++)
    w.push(add(smallSigma1(w[t - 2]), w[t - 7], smallSigma0(w[t - 15]), w[t - 16]));
  return w;
}

function compress(h: readonly number[], w: readonly number[]): number[] {
  let [a, b, c, d, e, f, g, hh] = h;
  for (let t = 0; t < 64; t++) {
    const t1 = add(hh, bigSigma1(e), ch(e, f, g), K[t], w[t]);
    const t2 = add(bigSigma0(a), maj(a, b, c));
    [hh, g, f, e, d, c, b, a] = [g, f, e, add(d, t1), c, b, a, add(t1, t2)];
  }
  return [a, b, c, d, e, f, g, hh].map((x, i) => add(h[i], x));
}

/** SHA-256 of the bytes, as 64 hex digits. */
export function sha256(bytes: Uint8Array): string {
  const block = pad(bytes);
  let h = [...H0];
  for (let i = 0; i < block.length; i += 64) h = compress(h, schedule(block.slice(i, i + 64)));
  return h.map(hex).join('');
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/** Number of differing bits of two hex strings of equal length. */
export function bitDistance(x: string, y: string): number {
  let n = 0;
  for (let i = 0; i < x.length; i++) {
    let v = parseInt(x[i], 16) ^ parseInt(y[i], 16);
    for (; v; v &= v - 1) n++;
  }
  return n;
}

const bytesGrid = (bytes: readonly number[]): string[][] =>
  Array.from({ length: Math.ceil(bytes.length / 16) }, (_, r) =>
    bytes.slice(16 * r, 16 * r + 16).map((b) => b.toString(16).padStart(2, '0')),
  );

export const SHA_256: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'sha-256',
  legend: [
    { state: 'visited', label: 'Message bytes' },
    { state: 'pivot', label: 'Padding: 0x80 and zeros' },
    { state: 'found', label: 'Length / final hash' },
    { state: 'new', label: 'Changed this round (a and e)' },
    { state: 'active', label: 'Word used in this round' },
    { state: 'swap', label: 'Different bit after one change' },
  ],
  fields: [
    {
      id: 'message',
      label: `Message (up to ${MAX_BYTES} bytes)`,
      kind: 'text',
      default: 'abc',
      placeholder: 'any short text; empty is allowed',
    },
    {
      id: 'avalanche',
      label: 'Afterwards',
      kind: 'choice',
      default: 'on',
      options: [
        { id: 'on', label: 'Change one bit and compare' },
        { id: 'off', label: 'Stop at the hash' },
      ],
    },
  ],
  examples: [
    { label: 'Empty message', values: { message: '' } },
    { label: 'A sentence', values: { message: 'The quick brown fox jumps over the lazy dog' } },
  ],
  help: 'The message is limited to one 64-byte block so that every round stays readable; longer messages simply run the same 64 rounds once per block, starting from the previous result.',
  predictable: false,
  code: () => CODE,
  random: (rand, v) => {
    const words = ['abc', 'hello', 'hash', 'block', 'chain', 'salt', 'key', 'bit', 'byte'];
    return {
      ...v,
      message: Array.from(
        { length: randomInt(rand, 1, 4) },
        () => words[randomInt(rand, 0, words.length - 1)],
      ).join(' '),
      avalanche: rand() < 0.5 ? 'on' : 'off',
    };
  },
  run: (v) => {
    const text = v['message'] ?? '';
    const bytes = utf8(text);
    if (bytes.length > MAX_BYTES)
      throw new InputError(
        `Keep the message to at most ${MAX_BYTES} bytes (it has ${bytes.length}) so it fits into one 64-byte block.`,
      );
    const block = pad(bytes);
    const w = schedule(block);
    let grid: string[][] = [];
    let gridMark: (r: number, c: number) => VisualState | undefined = () => undefined;
    let gridLabel = 'message bytes (hex)';
    let regs: number[] = [];
    let regMarks: Record<number, VisualState> = {};
    let compare: { label: string; values: string[]; marks: Record<number, VisualState> } | null =
      null;

    const t = new SceneTracer(() => {
      const panels: ScenePanel[] = [
        matrixPanel(gridLabel, grid.length ? grid : [['–']], gridMark, { cellSize: 92 }),
      ];
      if (regs.length)
        panels.push(cellsPanel('working variables a … h', regs.map(hex), regMarks, [], NAMES));
      if (compare) panels.push(cellsPanel(compare.label, compare.values, compare.marks));
      return {
        chips: [
          { label: 'message', value: `${bytes.length} bytes` },
          { label: 'block', value: '64 bytes = 16 words' },
          { label: 'rounds', value: 64 },
        ],
        panels,
      };
    });

    t.snap(
      `Goal: turn "${text}" into a 256-bit fingerprint that changes completely when the message changes even a little, and that cannot be traced back. SHA-256 pads the message into a 64-byte block, stretches it into 64 words, and stirs them into eight 32-bit registers in 64 rounds of rotations, XORs and additions.`,
      -1,
      { bytes: bytes.length },
    );
    grid = bytesGrid([...bytes]);
    gridMark = () => 'visited';
    t.snap(
      bytes.length
        ? `As UTF-8 bytes the message is ${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join(' ')} (${bytes.length} bytes, ${bytes.length * 8} bits).`
        : 'The message is empty: 0 bytes. SHA-256 still has a fixed answer for it.',
      0,
      { bytes: bytes.length, bits: bytes.length * 8 },
    );
    grid = bytesGrid(block);
    gridLabel = 'padded block (64 bytes, hex)';
    gridMark = (r, c) => {
      const i = 16 * r + c;
      return i < bytes.length
        ? 'visited'
        : i === bytes.length
          ? 'pivot'
          : i >= 56
            ? 'found'
            : 'muted';
    };
    t.snap(
      `Pad to 64 bytes: after the message comes the byte 80 (a single 1 bit), then ${56 - bytes.length - 1} zero bytes, then the length ${bytes.length * 8} as an 8-byte number. The length at the end stops two different messages from padding into the same block.`,
      1,
      { zeros: 56 - bytes.length - 1, lengthBits: bytes.length * 8 },
    );
    grid = Array.from({ length: 8 }, (_, r) => w.slice(8 * r, 8 * r + 8).map(hex));
    gridLabel = 'message schedule W[0…63]';
    gridMark = (r, c) => (8 * r + c < 16 ? 'visited' : 8 * r + c === 16 ? 'active' : undefined);
    t.snap(
      `The block gives the first 16 words W[0…15]. Every later word mixes four earlier ones, e.g. W[16] = σ1(W[14]) + W[9] + σ0(W[1]) + W[0] = ${hex(smallSigma1(w[14]))} + ${hex(w[9])} + ${hex(smallSigma0(w[1]))} + ${hex(w[0])} = ${hex(w[16])} (mod 2³²). σ0 and σ1 rotate and shift the bits so every input bit spreads into many places.`,
      2,
      { 'W[16]': hex(w[16]) },
    );
    regs = [...H0];
    regMarks = {};
    t.snap(
      `Start the registers a … h at the fixed values H0 … H7 = ${H0.map(hex).join(' ')} – the fractional parts of √2, √3, √5 … √19, chosen so that nobody could hide a trick in them.`,
      3,
      Object.fromEntries(NAMES.map((n, i) => [n, hex(H0[i])])),
    );
    for (let tr = 0; tr < 64; tr++) {
      const [a, b, c, d, e, f, g, hh] = regs;
      const s1 = bigSigma1(e);
      const chv = ch(e, f, g);
      const t1 = add(hh, s1, chv, K[tr], w[tr]);
      const s0 = bigSigma0(a);
      const mj = maj(a, b, c);
      const t2 = add(s0, mj);
      regs = [add(t1, t2), a, b, c, add(d, t1), e, f, g];
      regMarks = { 0: 'new', 4: 'new' };
      gridMark = (r, col) =>
        8 * r + col === tr ? 'active' : 8 * r + col < tr ? 'muted' : undefined;
      t.snap(
        tr === 0
          ? `Round 1: T1 = h + Σ1(e) + Ch(e, f, g) + K[0] + W[0] = ${hex(hh)} + ${hex(s1)} + ${hex(chv)} + ${hex(K[0])} + ${hex(w[0])} = ${hex(t1)}; T2 = Σ0(a) + Maj(a, b, c) = ${hex(s0)} + ${hex(mj)} = ${hex(t2)}. Ch picks bits of f or g depending on e; Maj takes the majority bit of a, b, c. New a = T1 + T2 = ${hex(regs[0])}, new e = d + T1 = ${hex(regs[4])}; the other six registers just move one place down.`
          : `Round ${tr + 1} uses W[${tr}] = ${hex(w[tr])} and K[${tr}] = ${hex(K[tr])}: T1 = ${hex(t1)}, T2 = ${hex(t2)}, so a = ${hex(regs[0])} and e = ${hex(regs[4])}; b, c, d and f, g, h take the old a, b, c and e, f, g.`,
        tr === 0 ? 4 : 5,
        { round: tr + 1, T1: hex(t1), T2: hex(t2), a: hex(regs[0]), e: hex(regs[4]) },
      );
    }
    const final = regs.map((x, i) => add(H0[i], x));
    const digest = final.map(hex).join('');
    regs = final;
    regMarks = Object.fromEntries(final.map((_, i) => [i, 'found']));
    gridMark = () => 'muted';
    t.snap(
      `Add each register to its start value: H0 = ${hex(H0[0])} + … = ${hex(final[0])}, and so on. Adding the start values back makes the rounds impossible to run backwards. The hash is ${digest}.`,
      6,
      { hash: digest },
    );
    let distance = -1;
    if (v['avalanche'] !== 'off') {
      const other = bytes.length ? Uint8Array.from(bytes) : new Uint8Array([0x01]);
      if (bytes.length) other[other.length - 1] ^= 1;
      const otherText = new TextDecoder().decode(other);
      const h2 = sha256(other);
      distance = bitDistance(digest, h2);
      compare = {
        label: 'hash of the changed message (hex digits that differ are marked)',
        values: [...h2],
        marks: Object.fromEntries(
          [...h2].map((ch2, i) => [i, ch2 === digest[i] ? 'muted' : 'swap'] as const),
        ),
      };
      t.snap(
        `Avalanche: flip just the lowest bit of the ${bytes.length ? 'last byte' : 'message (here: add one byte 01)'}${bytes.length ? ` ("${text}" → "${otherText}")` : ''}. The new hash ${h2} differs in ${distance} of 256 bits – about half, as if it were a fresh random number. That is why a hash cannot be steered towards a wanted value.`,
        6,
        { otherHash: h2, differentBits: distance },
      );
    }
    return t.finish(
      `SHA-256("${text}") = ${digest}. One block, 48 extra schedule words and 64 rounds turned ${bytes.length} bytes into 32 bytes${distance >= 0 ? `; changing one bit changed ${distance} bits of the result` : ''}. The same steps protect downloads, passwords (with salt and many rounds), Git commits and Bitcoin blocks.`,
      6,
      { hash: digest, rounds: 64, differentBits: distance >= 0 ? distance : 'not checked' },
    );
  },
};
