import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellPointer } from '../../../ui/array-cells/array-cells';
import { Frame } from '../../../shared/player/frame';
import { Scene, SceneTracer, cellsPanel, plural } from '../../../ui/scene-view/scene';

const CRC_CODE = [
  'append r zeros to the data (r = degree of the generator = its length − 1)',
  'for each bit from the left: if it is 1, XOR the generator under it',
  'the last r bits are the remainder: the CRC',
  'send data + CRC; this frame divides by the generator with remainder 0',
  'receiver: divide the received frame by the same generator',
  'remainder 0 → accept; anything else → an error was detected',
];

const HAMMING_CODE = [
  'positions 1, 2, 4, 8 … (powers of two) hold parity bits; the data fills the others',
  'parity bit p checks every position whose number has the bit p set',
  'set p so that its group holds an even number of 1s',
  'a bit may flip on the way',
  'receiver: recheck every group; the parity bits of failing groups add up to the syndrome',
  'syndrome 0 → no error; otherwise flip the bit at position = syndrome',
];

const bitsOf = (text: string | undefined, what: string, min: number, max: number): number[] => {
  const t = parseText(text, what, 40).replace(/[\s_]/g, '');
  if (!/^[01]+$/.test(t)) throw new InputError(`The ${what} may only contain 0 and 1.`);
  if (t.length < min || t.length > max)
    throw new InputError(`Use between ${min} and ${max} bits for the ${what} (found ${t.length}).`);
  return [...t].map(Number);
};

/** Remainder of `bits` (already followed by r zeros or by a CRC) divided by `gen` (mod 2). */
export function crcRemainder(bits: readonly number[], gen: readonly number[]): number[] {
  const w = [...bits];
  for (let i = 0; i + gen.length <= w.length; i++)
    if (w[i]) for (let j = 0; j < gen.length; j++) w[i + j] ^= gen[j];
  return w.slice(w.length - (gen.length - 1));
}

/** Hamming code word (positions 1..n, even parity) for the data bits. */
export function hammingEncode(data: readonly number[]): number[] {
  let r = 0;
  while (2 ** r < data.length + r + 1) r++;
  const n = data.length + r;
  const word = new Array<number>(n + 1).fill(0);
  let k = 0;
  for (let p = 1; p <= n; p++) if (p & (p - 1)) word[p] = data[k++];
  for (let j = 0; j < r; j++) {
    const p = 1 << j;
    let ones = 0;
    for (let q = 1; q <= n; q++) if (q & p && q !== p) ones += word[q];
    word[p] = ones % 2;
  }
  return word.slice(1);
}

/** Position of the flipped bit (0 = none) from the received Hamming word. */
export function hammingSyndrome(word: readonly number[]): number {
  let s = 0;
  for (let p = 1; p <= word.length; p <<= 1) {
    let ones = 0;
    for (let q = 1; q <= word.length; q++) if (q & p) ones += word[q - 1];
    if (ones % 2) s += p;
  }
  return s;
}

const show = (b: readonly number[]) => b.join('');

function runCrc(v: FieldValues): Frame<Scene>[] {
  const data = bitsOf(v['data'], 'data', 1, 24);
  const gen = bitsOf(v['generator'], 'generator', 2, 9);
  if (gen[0] !== 1) throw new InputError('The generator must start with 1 (its highest power).');
  if (gen.at(-1) !== 1)
    throw new InputError(
      'Let the generator end with 1 (the +1 term); otherwise some single-bit errors slip through.',
    );
  const r = gen.length - 1;
  const total = data.length + r;
  const flip = parseOneInt(v['flip'], 'the bit to flip', 0, 40);
  if (flip > total)
    throw new InputError(
      `The frame has ${total} bits (${data.length} data + ${r} CRC); flip a bit between 1 and ${total}, or 0 for none.`,
    );

  let label = 'dividend: data + r zeros';
  let work: number[] = [...data, ...new Array<number>(r).fill(0)];
  let at = -1;
  let marks: Record<number, VisualState> = {};
  let sent: number[] = [];

  const t = new SceneTracer(() => {
    const pointers: CellPointer[] = at >= 0 ? [{ index: at, label: 'lead bit' }] : [];
    const panels = [
      cellsPanel(
        label,
        work,
        marks,
        pointers,
        work.map((_, i) => String(i + 1)),
      ),
      cellsPanel(
        'generator under the lead bit',
        work.map((_, i) => (at >= 0 && i >= at && i < at + gen.length ? gen[i - at] : '')),
        at >= 0 ? Object.fromEntries(gen.map((_, j) => [at + j, 'compare'])) : {},
      ),
    ];
    if (sent.length)
      panels.push(
        cellsPanel(
          'frame sent: data + CRC',
          sent,
          Object.fromEntries(sent.map((_, i) => [i, i >= data.length ? 'found' : 'default'])),
        ),
      );
    return {
      chips: [
        { label: 'generator', value: show(gen) },
        { label: 'r (CRC bits)', value: r },
        { label: 'data bits', value: data.length },
      ],
      panels,
    };
  });

  const poly = gen
    .map((b, i) => (b ? (gen.length - 1 - i === 0 ? '1' : `x^${gen.length - 1 - i}`) : ''))
    .filter(Boolean)
    .join(' + ');
  t.snap(
    `Goal: let the receiver notice when bits of ${show(data)} change on the way. Treat the bits as a polynomial and divide it by the generator ${show(gen)} (${poly}) with XOR instead of subtraction; the ${plural(r, 'bit')} of remainder are sent along. The whole frame is then divisible by the generator – if it is not on arrival, something broke.`,
    -1,
    { data: show(data), generator: show(gen), r },
  );
  t.snap(`Append r = ${r} zeros (room for the remainder): ${show(work)}.`, 0, {
    dividend: show(work),
  });

  const divide = (lineXor: number) => {
    let steps = 0;
    for (let i = 0; i + gen.length <= work.length; i++) {
      at = i;
      if (!work[i]) {
        marks = { [i]: 'muted' };
        continue;
      }
      const before = show(work.slice(i, i + gen.length));
      for (let j = 0; j < gen.length; j++) work[i + j] ^= gen[j];
      steps++;
      const after = show(work.slice(i, i + gen.length));
      marks = Object.fromEntries(gen.map((_, j) => [i + j, 'swap']));
      t.snap(
        `Bit ${i + 1} is 1, so the generator fits here: ${before} XOR ${show(gen)} = ${after}. The leading 1 becomes 0 – it has been divided away${i > 0 ? '; the 0 bits before it were skipped (the generator does not fit under a 0)' : ''}.`,
        lineXor,
        { position: i + 1, before, after },
      );
    }
    at = -1;
    return steps;
  };

  const steps1 = divide(1);
  const crc = work.slice(data.length);
  marks = Object.fromEntries(crc.map((_, j) => [data.length + j, 'found']));
  t.snap(
    `Only the last ${plural(r, 'bit')} can still be 1: the remainder is ${show(crc)} after ${plural(steps1, 'XOR')}. That is the CRC.`,
    2,
    { crc: show(crc) },
  );
  sent = [...data, ...crc];
  t.snap(
    `Send ${show(data)} followed by the CRC ${show(crc)}: ${show(sent)}. Replacing the zeros by the remainder makes the frame an exact multiple of the generator.`,
    3,
    { frame: show(sent) },
  );

  const got = [...sent];
  if (flip) got[flip - 1] ^= 1;
  work = [...got];
  label = 'received frame';
  marks = flip ? { [flip - 1]: 'removed' } : {};
  t.snap(
    flip
      ? `On the way, bit ${flip} flips: ${show(sent)} → ${show(got)}. The receiver does not know that; it divides by ${show(gen)} again.`
      : `The frame arrives unchanged: ${show(got)}. The receiver divides it by ${show(gen)} again.`,
    4,
    { received: show(got), flipped: flip || 'none' },
  );
  const steps2 = divide(4);
  const rem = work.slice(data.length);
  const ok = rem.every((b) => b === 0);
  marks = Object.fromEntries(rem.map((_, j) => [data.length + j, ok ? 'sorted' : 'removed']));
  t.snap(
    ok
      ? `Remainder ${show(rem)}: the frame divides exactly, so the receiver accepts it.${flip ? ' (This flip was not caught – it happens only when the error itself is a multiple of the generator.)' : ''}`
      : `Remainder ${show(rem)} ≠ 0: the frame is not a multiple of the generator, so the receiver knows it is damaged and asks for it again. A CRC detects the error but cannot say which bit it was.`,
    5,
    { remainder: show(rem), accepted: ok },
  );
  return t.finish(
    `CRC with a ${r}-bit remainder: ${plural(steps1, 'XOR')} to compute it and ${plural(steps2, 'XOR')} to check it. ${ok ? 'The frame was accepted.' : `The flip of bit ${flip} was detected.`} A generator with r bits of remainder catches every single-bit error and every burst of up to ${r} bits; Ethernet uses a 33-bit generator (CRC-32).`,
    5,
    { crc: show(crc), detected: !ok, xors: steps1 + steps2 },
  );
}

function runHamming(v: FieldValues): Frame<Scene>[] {
  const data = bitsOf(v['data'], 'data', 1, 16);
  const word = hammingEncode(data);
  const n = word.length;
  const r = n - data.length;
  const flip = parseOneInt(v['flip'], 'the bit to flip', 0, 40);
  if (flip > n)
    throw new InputError(
      `The code word has ${n} bits (${data.length} data + ${r} parity); flip a bit between 1 and ${n}, or 0 for none.`,
    );
  const isParity = (p: number) => (p & (p - 1)) === 0;
  let cells: (number | string)[] = Array.from({ length: n }, (_, i) =>
    isParity(i + 1) ? '?' : word[i],
  );
  let marks: Record<number, VisualState> = {};
  let label = 'code word (positions 1…n)';
  const syn: string[] = [];

  const t = new SceneTracer(() => ({
    chips: [
      { label: 'data bits', value: data.length },
      { label: 'parity bits', value: r },
      { label: 'code word', value: `${n} bits` },
      { label: 'syndrome', value: syn.length ? syn.join(' + ') : '–' },
    ],
    panels: [
      cellsPanel(
        label,
        cells,
        marks,
        [],
        cells.map((_, i) => `${i + 1}${isParity(i + 1) ? ' p' : ''}`),
      ),
    ],
  }));

  t.snap(
    `Goal: send ${show(data)} so that the receiver can not only notice but also repair one flipped bit. Hamming adds ${plural(r, 'parity bit')} at the positions 1, 2, 4 … Every position number is a sum of powers of two, so every bit is checked by its own combination of parity bits. When one bit flips, exactly the checks that cover it fail – and their numbers add up to its position.`,
    -1,
    { data: show(data), n, r },
  );
  marks = Object.fromEntries(cells.map((_, i) => [i, isParity(i + 1) ? 'pivot' : 'visited']));
  t.snap(
    `${data.length} data bits need ${r} parity bits, because 2^${r} = ${2 ** r} ≥ ${data.length} + ${r} + 1 (one number for every position plus one for "no error"). The data fills the positions that are not powers of two.`,
    0,
    { positions: n },
  );
  for (let p = 1; p <= n; p <<= 1) {
    const group = Array.from({ length: n }, (_, i) => i + 1).filter((q) => q & p);
    const others = group.filter((q) => q !== p);
    const ones = others.reduce((s, q) => s + word[q - 1], 0);
    cells[p - 1] = word[p - 1];
    marks = Object.fromEntries(group.map((q) => [q - 1, q === p ? 'found' : 'compare']));
    t.snap(
      `Parity bit ${p} checks the positions whose number contains ${p}: ${group.join(', ')}. The others hold ${plural(ones, 'one')}, so p${p} = ${word[p - 1]} makes the group even.`,
      word[p - 1] ? 2 : 1,
      { p, group: group.join(' '), ones, ['p' + p]: word[p - 1] },
    );
  }
  marks = Object.fromEntries(cells.map((_, i) => [i, isParity(i + 1) ? 'found' : 'default']));
  t.snap(`The code word to send: ${show(word)}.`, 2, { word: show(word) });

  const got = [...word];
  if (flip) got[flip - 1] ^= 1;
  cells = [...got];
  label = 'received word';
  marks = flip ? { [flip - 1]: 'removed' } : {};
  t.snap(
    flip
      ? `Bit ${flip} flips on the way: ${show(word)} → ${show(got)}. The receiver only sees ${show(got)}.`
      : `The word arrives unchanged: ${show(got)}.`,
    3,
    { received: show(got) },
  );
  for (let p = 1; p <= n; p <<= 1) {
    const group = Array.from({ length: n }, (_, i) => i + 1).filter((q) => q & p);
    const ones = group.reduce((s, q) => s + got[q - 1], 0);
    const fail = ones % 2 === 1;
    if (fail) syn.push(String(p));
    marks = Object.fromEntries(group.map((q) => [q - 1, fail ? 'swap' : 'sorted']));
    t.snap(
      `Check group ${p} (positions ${group.join(', ')}): ${plural(ones, 'one')} – ${fail ? `odd, so it fails and adds ${p} to the syndrome` : 'even, it passes'}.`,
      4,
      { group: p, ones, fails: fail },
    );
  }
  const s = hammingSyndrome(got);
  const fixed = [...got];
  if (s && s <= n) fixed[s - 1] ^= 1;
  cells = [...fixed];
  label = 'corrected word';
  marks = s ? { [s - 1]: 'found' } : {};
  t.snap(
    s
      ? `Syndrome = ${syn.join(' + ')} = ${s}: bit ${s} is wrong. Flip it back → ${show(fixed)}.`
      : 'Syndrome = 0: every group is even, so no bit flipped.',
    5,
    { syndrome: s },
  );
  const out = fixed.filter((_, i) => !isParity(i + 1));
  marks = Object.fromEntries(
    cells.map((_, i) => [i, isParity(i + 1) ? 'muted' : 'sorted'] as const),
  );
  return t.finish(
    `The receiver reads the data back from the non-parity positions: ${show(out)} ${show(out) === show(data) ? '= the data that was sent' : ''}. ${plural(r, 'parity bit')} protect ${plural(data.length, 'data bit')} (${n} in all) against any single flipped bit. Two flips would give a wrong syndrome; an extra overall parity bit (SECDED, used in ECC memory) at least detects that.`,
    5,
    { data: show(out), syndrome: s, corrected: s > 0 },
  );
}

export const CRC_HAMMING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'crc-hamming',
  legend: [
    { state: 'compare', label: 'Bits under the generator / in a parity group' },
    { state: 'swap', label: 'Just XORed / failing group' },
    { state: 'found', label: 'CRC or parity bit' },
    { state: 'removed', label: 'Flipped on the way' },
    { state: 'sorted', label: 'Check passed' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Code',
      kind: 'choice',
      default: 'crc',
      options: [
        { id: 'crc', label: 'CRC: detect' },
        { id: 'hamming', label: 'Hamming: repair' },
      ],
    },
    { id: 'data', label: 'Data bits', kind: 'text', default: '11010011101100' },
    {
      id: 'generator',
      label: 'CRC generator (bits of the polynomial)',
      kind: 'text',
      default: '1011',
    },
    {
      id: 'flip',
      label: 'Flip this bit on the way (0 = none)',
      kind: 'number',
      default: '5',
      min: 0,
      max: 40,
    },
  ],
  examples: [
    { label: 'Hamming (7,4)', values: { mode: 'hamming', data: '1011', flip: '6' } },
    { label: 'CRC, no error', values: { data: '1101011011', generator: '10011', flip: '0' } },
    { label: 'CRC-8 generator', values: { data: '1010001101', generator: '100000111' } },
  ],
  help: 'CRC only detects: the receiver asks for the frame again. Hamming repairs a single flipped bit on its own, at the price of more extra bits per data bit.',
  code: (v) => (v['mode'] === 'hamming' ? HAMMING_CODE : CRC_CODE),
  random: (rand, v) => {
    const hamming = rand() < 0.5;
    const bits = (k: number, lead = false) =>
      Array.from({ length: k }, (_, i) => (lead && i === 0 ? 1 : randomInt(rand, 0, 1))).join('');
    const len = hamming ? randomInt(rand, 4, 11) : randomInt(rand, 6, 16);
    const glen = randomInt(rand, 3, 6);
    const gen = `1${bits(glen - 2)}1`;
    const total = hamming ? hammingEncode([...bits(len)].map(Number)).length : len + glen - 1;
    return {
      ...v,
      mode: hamming ? 'hamming' : 'crc',
      data: bits(len, true),
      generator: gen,
      flip: String(rand() < 0.2 ? 0 : randomInt(rand, 1, total)),
    };
  },
  run: (v) => (v['mode'] === 'hamming' ? runHamming(v) : runCrc(v)),
};
