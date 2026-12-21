import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { ScenePanel, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { parseSpaceOps } from './space-ops';

type Method = 'contiguous' | 'linked' | 'indexed' | 'inode';
const BLOCKS = 32;
const COLS = 8;
/** Pointers to data blocks that fit into the inode itself. */
const DIRECT = 3;

interface FileEntry {
  readonly name: string;
  /** Data blocks in order. */
  readonly data: readonly number[];
  /** Block that holds pointers, or -1. */
  readonly index: number;
}

const CODE: Record<Method, readonly string[]> = {
  contiguous: [
    'create(file, n):',
    '  find the first n free blocks in a row; none: fail',
    '  directory[file] ← start, n',
    'delete(file): mark its blocks as free',
    'read block k: go to start + k − 1',
  ],
  linked: [
    'create(file, n):',
    '  take any n free blocks',
    '  each block stores the number of the next one',
    'delete(file): mark its blocks as free',
    'read block k: start at the first block, follow k − 1 pointers',
  ],
  indexed: [
    'create(file, n):',
    '  take any n free blocks and one more as index block',
    '  index block ← numbers of all data blocks',
    'delete(file): mark its blocks as free',
    'read block k: read the index block, then go to index[k]',
  ],
  inode: [
    'create(file, n):',
    `  take any n free blocks; one more if n > ${DIRECT}`,
    `  inode ← the first ${DIRECT} block numbers; the rest goes into the indirect block`,
    'delete(file): mark its blocks as free',
    `read block k: k ≤ ${DIRECT}: directly; else through the indirect block`,
  ],
};

export const FILE_ALLOCATION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'file-allocation',
  legend: [
    { state: 'visited', label: 'Data block' },
    { state: 'pivot', label: 'Block with pointers' },
    { state: 'new', label: 'New' },
    { state: 'active', label: 'Read' },
    { state: 'removed', label: 'Freed / no room' },
  ],
  help: `The disk has ${BLOCKS} blocks. Write A5 to create a file A with 5 blocks and -A to delete it. With "Then read" D4 the fourth block of file D is read. Small numbers in a block show the next block.`,
  fields: [
    {
      id: 'method',
      label: 'Method',
      kind: 'select',
      default: 'contiguous',
      options: [
        { id: 'contiguous', label: 'Contiguous' },
        { id: 'linked', label: 'Linked' },
        { id: 'indexed', label: 'Indexed' },
        { id: 'inode', label: 'Inode' },
      ],
    },
    { id: 'ops', label: 'Files', kind: 'text', default: 'A6, B5, C7, -B, D8, -A, E9' },
    { id: 'read', label: 'Then read', kind: 'text', default: 'D6' },
  ],
  examples: [
    { label: 'Linked: the same files', values: { method: 'linked' } },
    { label: 'Indexed: the same files', values: { method: 'indexed' } },
    { label: 'Inode with an indirect block', values: { method: 'inode' } },
  ],
  code: (v) => CODE[v['method'] as Method],
  random: (rand) => {
    const n = () => randomInt(rand, 2, 8);
    const d = n();
    return {
      ops: `A${n()}, B${n()}, C${n()}, -${'ABC'[randomInt(rand, 0, 2)]}, D${d}, E${n()}`,
      read: `D${randomInt(rand, 1, d)}`,
    };
  },
  run: (v) => {
    const method = v['method'] as Method;
    const ops = parseSpaceOps(v['ops'], 'files', BLOCKS, 12);
    const m = /^([A-Z])(\d{1,2})$/.exec((v['read'] ?? '').trim().toUpperCase());
    if (!m || Number(m[2]) < 1)
      throw new InputError('Write a file and the number of its block to read, e.g. D3.');
    const target = { name: m[1], k: Number(m[2]) };

    let files: FileEntry[] = [];
    const marks = new Map<number, VisualState>();
    let failed = 0;
    let reads = 0;
    const used = () =>
      new Set(files.flatMap((f) => [...f.data, ...(f.index >= 0 ? [f.index] : [])]));
    const free = () => {
      const u = used();
      return Array.from({ length: BLOCKS }, (_, i) => i).filter((i) => !u.has(i));
    };
    const disk = (): ScenePanel => ({
      kind: 'matrix',
      label: 'disk blocks',
      rowHeaders: Array.from({ length: BLOCKS / COLS }, (_, r) => `${r * COLS}`),
      colHeaders: Array.from({ length: COLS }, (_, c) => `+${c}`),
      rows: Array.from({ length: BLOCKS / COLS }, (_, r) =>
        Array.from({ length: COLS }, (_, c) => {
          const b = r * COLS + c;
          const f = files.find((x) => x.index === b || x.data.includes(b));
          if (!f) return { value: '', state: marks.get(b) ?? ('default' as const) };
          const isIndex = f.index === b;
          const pos = f.data.indexOf(b);
          const next = f.data[pos + 1];
          return {
            value: isIndex ? `${f.name}*` : `${f.name}${pos + 1}`,
            state: marks.get(b) ?? (isIndex ? ('pivot' as const) : ('visited' as const)),
            sub:
              method === 'linked' && !isIndex
                ? next === undefined
                  ? 'end'
                  : `→${next}`
                : undefined,
          };
        }),
      ),
    });
    const directory = (): ScenePanel => {
      if (!files.length) return { kind: 'cells', label: 'directory', cells: [] };
      const cols = {
        contiguous: ['start', 'blocks'],
        linked: ['first', 'last'],
        indexed: ['index', 'blocks'],
        inode: ['ptr 1', 'ptr 2', 'ptr 3', 'indir.'],
      }[method];
      return matrixPanel(
        method === 'inode' ? 'inodes' : 'directory',
        files.map((f) => {
          if (method === 'contiguous') return [f.data[0], f.data.length];
          if (method === 'linked') return [f.data[0], f.data.at(-1)!];
          if (method === 'indexed') return [f.index, f.data.length];
          return [
            ...Array.from({ length: DIRECT }, (_, i) => f.data[i] ?? '–'),
            f.index < 0 ? '–' : f.index,
          ];
        }),
        () => undefined,
        { rows: files.map((f) => f.name), cols },
      );
    };
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'free blocks', value: free().length },
        { label: 'failed', value: failed },
        { label: 'disk reads', value: reads },
      ],
      panels: [disk(), directory()],
    }));
    const snap = (
      note: string,
      line: number,
      colours: readonly (readonly [number, VisualState])[] = [],
    ) => {
      marks.clear();
      for (const [b, s] of colours) marks.set(b, s);
      t.snap(note, line, { free: free().length, reads });
    };
    const list = (b: readonly number[]) => b.join(', ');
    snap(
      `Goal: decide which disk blocks a file gets, and find each block again later. ${
        {
          contiguous: 'Contiguous: all blocks of a file lie next to each other.',
          linked: 'Linked: the blocks can be anywhere, and each one points to the next.',
          indexed: 'Indexed: one extra block per file holds the list of all its blocks.',
          inode: `Inode: a small record per file with ${DIRECT} direct pointers and, for longer files, one indirect block full of pointers. Unix systems work like this.`,
        }[method]
      }`,
      -1,
    );
    for (const op of ops) {
      if (op.kind === 'free') {
        const f = files.find((x) => x.name === op.name);
        if (!f) {
          snap(`File ${op.name} could not be created before, so there is nothing to delete.`, 3);
          continue;
        }
        files = files.filter((x) => x !== f);
        const gone = [...f.data, ...(f.index >= 0 ? [f.index] : [])];
        snap(
          `Delete file ${op.name}: ${plural(gone.length, 'block')} free again (${list(gone)}).`,
          3,
          gone.map((b) => [b, 'removed'] as const),
        );
        continue;
      }
      const { name, size } = op;
      const empty = free();
      if (method === 'contiguous') {
        const start = empty.findIndex((b, i) => empty[i + size - 1] === b + size - 1);
        if (start < 0) {
          failed++;
          snap(
            empty.length >= size
              ? `File ${name} needs ${size} blocks in a row. ${empty.length} blocks are free, but not next to each other: external fragmentation. The file cannot be created.`
              : `File ${name} needs ${size} blocks, but only ${empty.length} are free.`,
            1,
            empty.map((b) => [b, 'removed'] as const),
          );
          continue;
        }
        const data = empty.slice(start, start + size);
        snap(
          `File ${name} needs ${plural(size, 'block')}${size > 1 ? ' in a row' : ''}. The first gap that is large enough starts at block ${data[0]}.`,
          1,
          data.map((b) => [b, 'new'] as const),
        );
        files = [...files, { name, data, index: -1 }];
        snap(
          `The directory only needs the start ${data[0]} and the length ${size}.`,
          2,
          data.map((b) => [b, 'new'] as const),
        );
        continue;
      }
      const extra = method === 'indexed' || (method === 'inode' && size > DIRECT);
      const need = size + (extra ? 1 : 0);
      if (empty.length < need) {
        failed++;
        snap(
          `File ${name} needs ${plural(need, 'block')}${extra ? ' including one for pointers' : ''}, but only ${empty.length} are free.`,
          1,
          empty.map((b) => [b, 'removed'] as const),
        );
        continue;
      }
      const taken = empty.slice(0, need);
      const index = extra ? taken[0] : -1;
      const data = extra ? taken.slice(1) : taken;
      snap(
        `File ${name} takes the first ${plural(need, 'free block')}: ${list(taken)}. They do not have to be neighbours.`,
        1,
        taken.map((b) => [b, 'new'] as const),
      );
      files = [...files, { name, data, index }];
      snap(
        method === 'linked'
          ? `Each block stores the number of the next one: ${data.join(' → ')} → end.`
          : method === 'indexed'
            ? `Block ${index} becomes the index block (${name}*). It holds the list ${list(data)}.`
            : extra
              ? `The inode points directly to ${list(data.slice(0, DIRECT))}. The other numbers, ${list(data.slice(DIRECT))}, are stored in the indirect block ${index} (${name}*).`
              : `The file is short: its inode points directly to ${list(data)}.`,
        2,
        [...data.map((b) => [b, 'new'] as const), ...(extra ? [[index, 'pivot'] as const] : [])],
      );
    }

    const file = files.find((f) => f.name === target.name);
    const block = file?.data[target.k - 1];
    if (!file || block === undefined)
      snap(
        file
          ? `File ${target.name} has only ${plural(file.data.length, 'block')}, so block ${target.k} cannot be read.`
          : `File ${target.name} does not exist at the end, so nothing can be read.`,
        4,
      );
    else if (method === 'linked')
      for (let i = 0; i < target.k; i++) {
        reads++;
        snap(
          i === target.k - 1
            ? `Read block ${block}: this is part ${target.k} of file ${file.name}. ${plural(reads, 'disk read')} for one block!`
            : `To find part ${target.k} of ${file.name}, read block ${file.data[i]} first. It points to block ${file.data[i + 1]}.`,
          4,
          file.data.slice(0, i + 1).map((b) => [b, 'active'] as const),
        );
      }
    else {
      const indirect = method === 'indexed' || (method === 'inode' && target.k > DIRECT);
      if (indirect) {
        reads++;
        snap(
          `Read block ${file.index} (${file.name}*). It says that part ${target.k} is in block ${block}.`,
          4,
          [[file.index, 'active']],
        );
      }
      reads++;
      snap(
        method === 'contiguous'
          ? `Part ${target.k} of ${file.name} is in block ${file.data[0]} + ${target.k} − 1 = ${block}. One disk read is enough.`
          : `Read block ${block}: part ${target.k} of ${file.name}. ${plural(reads, 'disk read')}.`,
        4,
        [[block, 'active']],
      );
    }
    marks.clear();
    return t.finish(
      `${plural(failed, 'file')} could not be created, ${free().length} blocks are free${reads ? `, and reading ${target.name}${target.k} took ${plural(reads, 'disk read')}` : ''}. ${
        {
          contiguous:
            'Reading is as fast as possible, but the free space breaks into pieces and a file can hardly grow.',
          linked:
            'No space is lost between files and they can grow, but jumping into the middle of a file is slow.',
          indexed:
            'Every part of a file is two reads away, but even a tiny file needs an index block.',
          inode:
            'Short files need no extra block, and long ones cost one more read. Real inodes also have double and triple indirect blocks.',
        }[method]
      }`,
      4,
      {
        failed,
        free: free().length,
        reads,
        files: files.map((f) => `${f.name}:${f.data.join('-')}`).join(' '),
      },
    );
  },
};
