import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';

type Level = '0' | '1' | '4' | '5';

interface Block {
  readonly value: number;
  readonly parity: boolean;
}

const bits = (x: number) => x.toString(2).padStart(4, '0');
const xor = (list: readonly number[]) => list.reduce((a, b) => a ^ b, 0);

/** Disk that holds the parity of a row. */
export const parityDisk = (level: Level, row: number, disks: number): number =>
  level === '4' ? disks - 1 : level === '5' ? disks - 1 - (row % disks) : -1;

const CODE: Record<Level, readonly string[]> = {
  '0': [
    'for each data block i',
    '  write it to disk i mod n                ▸ striping',
    'a disk fails: its blocks are lost',
  ],
  '1': [
    'for each data block',
    '  write the same block to every disk      ▸ mirroring',
    'a disk fails: copy everything from another disk',
  ],
  '4': [
    'for each row of n − 1 data blocks',
    '  write them to the first n − 1 disks',
    '  parity ← XOR of the row; write it to the last disk',
    'a disk fails: lost block ← XOR of the other blocks in the row',
  ],
  '5': [
    'for each row of n − 1 data blocks',
    '  write them to all disks but one',
    '  parity ← XOR of the row; its disk changes with every row',
    'a disk fails: lost block ← XOR of the other blocks in the row',
  ],
};

export const RAID: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'raid',
  legend: [
    { state: 'visited', label: 'Data' },
    { state: 'pivot', label: 'Parity' },
    { state: 'new', label: 'Just written' },
    { state: 'compare', label: 'Used for the calculation' },
    { state: 'removed', label: 'Lost' },
    { state: 'found', label: 'Rebuilt' },
  ],
  help: 'Every block holds a number from 0 to 15. The small text shows its four bits; a P marks parity.',
  fields: [
    {
      id: 'level',
      label: 'Level',
      kind: 'choice',
      default: '5',
      options: [
        { id: '0', label: 'RAID 0' },
        { id: '1', label: 'RAID 1' },
        { id: '4', label: 'RAID 4' },
        { id: '5', label: 'RAID 5' },
      ],
    },
    {
      id: 'data',
      label: 'Data blocks (0–15)',
      kind: 'text',
      default: '5, 12, 9, 3, 14, 7, 10, 1, 6',
    },
    { id: 'disks', label: 'Disks', kind: 'number', default: '4', min: 3, max: 6 },
    { id: 'fail', label: 'Disk that fails', kind: 'number', default: '2', min: 1, max: 6 },
  ],
  examples: [
    { label: 'No protection', values: { level: '0' } },
    { label: 'Copies on every disk', values: { level: '1', data: '5, 12, 9', disks: '3' } },
  ],
  code: (v) => CODE[v['level'] as Level],
  random: (rand) => {
    const disks = randomInt(rand, 3, 5);
    return {
      disks: String(disks),
      fail: String(randomInt(rand, 1, disks)),
      data: Array.from({ length: (disks - 1) * 3 }, () => randomInt(rand, 0, 15)).join(', '),
    };
  },
  run: (v) => {
    const level = v['level'] as Level;
    const data = parseInts(v['data'], { what: 'data blocks', maxCount: 15, lo: 0, hi: 15 });
    const n = parseOneInt(v['disks'], 'the number of disks', 3, 6);
    const fail = parseOneInt(v['fail'], 'the disk that fails', 1, 6) - 1;
    if (fail >= n) throw new InputError(`There are only ${n} disks, so choose one from 1 to ${n}.`);
    const perRow = level === '0' ? n : level === '1' ? 1 : n - 1;
    const height = Math.ceil(data.length / perRow);
    const grid: (Block | null)[][] = Array.from({ length: height }, () =>
      Array.from({ length: n }, () => null),
    );
    let marks: Record<string, VisualState> = {};
    let broken = false;
    const key = (r: number, d: number) => `${r},${d}`;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'data blocks', value: data.length },
        { label: 'space for data', value: `${perRow} of ${n} disks` },
      ],
      panels: [
        {
          kind: 'matrix',
          label: 'disks',
          cellSize: 58,
          rowHeaders: grid.map((_, r) => `row ${r + 1}`),
          colHeaders: Array.from({ length: n }, (_, d) => `disk ${d + 1}`),
          rows: grid.map((row, r) =>
            row.map((b, d) => {
              const gone = broken && d === fail && !b;
              return {
                value: b ? b.value : gone ? '✗' : '',
                sub: b ? (b.parity ? `P ${bits(b.value)}` : bits(b.value)) : undefined,
                state:
                  marks[key(r, d)] ??
                  (gone ? 'removed' : !b ? 'default' : b.parity ? 'pivot' : 'visited'),
              };
            }),
          ),
        },
      ],
    }));
    const snap = (
      note: string,
      line: number,
      colours: Record<string, VisualState> = {},
      vars: Record<string, string | number> = {},
    ) => {
      marks = colours;
      t.snap(note, line, vars);
    };
    snap(
      `Goal: use ${n} disks as if they were one large disk. ${
        {
          '0': 'RAID 0 spreads the data over all disks. That is fast, but nothing protects it.',
          '1': 'RAID 1 stores every block on every disk. That is safe, but costs a lot of space.',
          '4': 'RAID 4 keeps one disk for parity, a checksum from which any one missing disk can be calculated.',
          '5': 'RAID 5 stores one parity block per row, from which any one missing disk can be calculated. The parity moves around, so no disk gets more work than the others.',
        }[level]
      }`,
      -1,
    );
    for (let r = 0; r < height; r++) {
      const row = data.slice(r * perRow, (r + 1) * perRow);
      const p = parityDisk(level, r, n);
      const places =
        level === '1'
          ? Array.from({ length: n }, (_, d) => d)
          : Array.from({ length: n }, (_, d) => d).filter((d) => d !== p);
      const fresh: Record<string, VisualState> = {};
      places.forEach((d, i) => {
        const value = level === '1' ? row[0] : row[i];
        if (value === undefined && p < 0) return;
        grid[r][d] = { value: value ?? 0, parity: false };
        fresh[key(r, d)] = 'new';
      });
      const padded = p >= 0 && row.length < perRow;
      snap(
        level === '1'
          ? `Write ${row[0]} to all ${n} disks.`
          : `Row ${r + 1}: write ${row.join(', ')} to ${plural(row.length, 'disk')} at the same time.${padded ? ' Missing blocks count as 0.' : ''}`,
        1,
        fresh,
      );
      if (p < 0) continue;
      const values = places.map((d) => grid[r][d]!.value);
      grid[r][p] = { value: xor(values), parity: true };
      snap(
        `Parity = ${values.join(' XOR ')} = ${xor(values)}, in bits ${values.map(bits).join(' ⊕ ')} = ${bits(xor(values))}. It goes to disk ${p + 1}.`,
        2,
        {
          ...Object.fromEntries(places.map((d) => [key(r, d), 'compare' as const])),
          [key(r, p)]: 'new',
        },
        { row: r + 1, parity: xor(values) },
      );
    }
    const before = grid.map((row) => row[fail]);
    broken = true;
    grid.forEach((row) => (row[fail] = null));
    const lost = before.filter(Boolean).length;
    snap(`Disk ${fail + 1} fails! ${plural(lost, 'block')} gone.`, CODE[level].length - 1);
    if (level !== '0')
      grid.forEach((row, r) => {
        const others = row.flatMap((b, d) => (b && d !== fail ? [{ b, d }] : []));
        const value = level === '1' ? others[0].b.value : xor(others.map((o) => o.b.value));
        row[fail] = { value, parity: before[r]!.parity };
        snap(
          level === '1'
            ? `Copy ${value} from disk ${others[0].d + 1} to the new disk.`
            : `Row ${r + 1}: ${others.map((o) => o.b.value).join(' XOR ')} = ${value}. That is exactly the lost block, because every number XOR itself is 0.`,
          CODE[level].length - 1,
          {
            ...Object.fromEntries(
              (level === '1' ? others.slice(0, 1) : others).map((o) => [
                key(r, o.d),
                'compare' as const,
              ]),
            ),
            [key(r, fail)]: 'found',
          },
          { row: r + 1, rebuilt: value },
        );
      });
    marks = {};
    const restored = grid.every((row, r) => row[fail]?.value === before[r]?.value);
    const share = Math.round((100 * perRow) / n);
    return t.finish(
      level === '0'
        ? `${plural(lost, 'block')} lost for good. RAID 0 uses 100 % of the space for data and is fast, but one broken disk destroys files on all of them.`
        : `Everything is back. ${share} % of the space holds data. ${
            level === '1'
              ? `It survives even ${plural(n - 1, 'broken disk')}.`
              : `One disk may fail, but a second one before the repair is finished would be too much.${level === '4' ? ' The parity disk is busy with every write; RAID 5 avoids that.' : ''}`
          } A RAID is no backup: a deleted file is deleted on all disks.`,
      CODE[level].length - 1,
      { restored, 'data %': share },
    );
  },
};
