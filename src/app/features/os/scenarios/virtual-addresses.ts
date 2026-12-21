import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

const PAGES = 8;
const FRAMES = 8;
const PAGE_BITS = 3;

/** `2, -, 5` : the frame of each page, or `-` for a page that is on disk. */
function parseTable(text: string | undefined): (number | null)[] {
  const tokens = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (tokens.length !== PAGES)
    throw new InputError(
      `The page table needs exactly ${PAGES} entries: a frame number or "-" for a page on disk.`,
    );
  const table = tokens.map((x) =>
    x === '-' ? null : parseOneInt(x, 'frame numbers', 0, FRAMES - 1),
  );
  const used = table.filter((x) => x !== null);
  if (new Set(used).size !== used.length)
    throw new InputError('Two pages cannot be in the same frame here. Use every frame only once.');
  return table;
}

export const VIRTUAL_ADDRESSES: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'virtual-addresses',
  legend: [
    { state: 'pivot', label: 'Page number' },
    { state: 'frontier', label: 'Offset' },
    { state: 'active', label: 'Looked at' },
    { state: 'found', label: 'Found' },
    { state: 'removed', label: 'Miss / page fault' },
    { state: 'new', label: 'Newly stored' },
  ],
  help: `The program has ${PAGES} pages, the computer ${FRAMES} frames of the same size. In the page table write the frame of each page, or "-" when the page is on disk.`,
  fields: [
    {
      id: 'size',
      label: 'Page size',
      kind: 'choice',
      default: '16',
      options: [
        { id: '16', label: '16 bytes' },
        { id: '64', label: '64 bytes' },
        { id: '256', label: '256 bytes' },
      ],
    },
    { id: 'addresses', label: 'Virtual addresses', kind: 'text', default: '37, 44, 5, 70, 40, 21' },
    { id: 'table', label: 'Page table (frames)', kind: 'text', default: '2, -, 5, 0, 7, -, 1, -' },
    { id: 'tlb', label: 'TLB entries', kind: 'number', default: '2', min: 1, max: 4 },
  ],
  examples: [
    { label: 'One page again and again', values: { addresses: '32, 33, 34, 35, 36, 37' } },
    { label: 'Jumping around', values: { addresses: '0, 32, 48, 64, 0, 32, 48, 64' } },
  ],
  code: () => [
    'page ← address div page size; offset ← address mod page size',
    'if page is in the TLB: frame ← TLB[page]              ▸ fast',
    'else: look up pageTable[page]                         ▸ 1 memory access',
    '  if page is on disk: load it into a free frame       ▸ page fault, very slow',
    '  store page → frame in the TLB (replace the oldest use)',
    'physical address ← frame · page size + offset',
  ],
  random: (rand, v) => {
    const size = Number(v['size']);
    const pages = Array.from({ length: 3 }, () => randomInt(rand, 0, PAGES - 1));
    return {
      addresses: Array.from(
        { length: 8 },
        () => pages[randomInt(rand, 0, 2)] * size + randomInt(rand, 0, size - 1),
      ).join(', '),
    };
  },
  run: (v) => {
    const size = Number(v['size']);
    const offsetBits = Math.log2(size);
    const addresses = parseInts(v['addresses'], {
      what: 'addresses',
      maxCount: 12,
      lo: 0,
      hi: PAGES * size - 1,
    });
    const table = parseTable(v['table']);
    const places = parseOneInt(v['tlb'], 'the number of TLB entries', 1, 4);
    let tlb: { readonly page: number; readonly frame: number }[] = []; // last used first
    let now = -1;
    let split = false;
    let tlbMark: [page: number, state: VisualState] | null = null;
    let tableMark: [page: number, state: VisualState] | null = null;
    const results: number[] = [];
    let [hits, faults, accesses] = [0, 0, 0];

    const t = new SceneTracer(() => {
      const address = addresses[Math.max(0, now)];
      const bits = address.toString(2).padStart(PAGE_BITS + offsetBits, '0');
      return {
        chips: [
          { label: 'TLB hits', value: hits },
          { label: 'page faults', value: faults },
          { label: 'memory accesses', value: accesses },
        ],
        panels: [
          cellsPanel(
            'virtual addresses',
            addresses,
            Object.fromEntries(
              addresses.map((_, i): [number, VisualState] => [
                i,
                i === now ? 'active' : results[i] !== undefined ? 'found' : 'default',
              ]),
            ),
            [],
            addresses.map((_, i) => (results[i] === undefined ? '' : `→ ${results[i]}`)),
          ),
          {
            kind: 'cells',
            label: 'address in binary',
            size: 34,
            cells: [...bits].map((b, i) => ({
              id: i,
              value: b,
              state: !split ? 'default' : i < PAGE_BITS ? 'pivot' : 'frontier',
              caption: !split ? '' : i === 0 ? 'page' : i === PAGE_BITS ? 'offset' : '',
            })),
          },
          matrixPanel(
            'TLB – last used first',
            Array.from({ length: places }, (_, i) =>
              tlb[i] ? [tlb[i].page, tlb[i].frame] : ['–', '–'],
            ),
            (r) =>
              tlb[r] && tlb[r].page === tlbMark?.[0]
                ? tlbMark[1]
                : tlbMark?.[0] === -1
                  ? 'removed'
                  : undefined,
            { cols: ['page', 'frame'] },
          ),
          cellsPanel(
            'page table – frame of each page',
            table.map((f) => f ?? '–'),
            tableMark ? { [tableMark[0]]: tableMark[1] } : {},
            [],
            table.map((_, i) => `${i}`),
          ),
        ],
      };
    });
    t.snap(
      `Goal: turn the addresses that a program uses into real memory addresses. Memory is cut into pages of ${size} bytes. The page table says where each page is, and the TLB remembers the last few answers.`,
      -1,
      { 'page size': size },
    );
    addresses.forEach((address, i) => {
      now = i;
      split = true;
      tlbMark = tableMark = null;
      const page = Math.floor(address / size);
      const offset = address % size;
      const vars = { address, page, offset };
      t.snap(
        `Address ${address}: page = ${address} div ${size} = ${page}, offset = ${address} mod ${size} = ${offset}. In binary you only cut the number: ${PAGE_BITS} bits for the page, ${offsetBits} for the offset.`,
        0,
        vars,
      );
      let frame: number;
      const entry = tlb.find((e) => e.page === page);
      if (entry) {
        frame = entry.frame;
        hits++;
        tlb = [entry, ...tlb.filter((e) => e !== entry)];
        tlbMark = [page, 'found'];
        t.snap(`TLB hit: page ${page} is in frame ${frame}. No need to read the page table.`, 1, {
          ...vars,
          frame,
        });
      } else {
        tlbMark = [-1, 'removed'];
        t.snap(`TLB miss: page ${page} is not among the last translations.`, 1, vars);
        accesses++;
        const known = table[page];
        tableMark = [page, known === null ? 'removed' : 'found'];
        if (known === null) {
          t.snap(
            `The page table, entry ${page}, says: not in memory. That is a page fault, and the operating system takes over.`,
            2,
            vars,
          );
          faults++;
          frame = Array.from({ length: FRAMES }, (_, f) => f).find((f) => !table.includes(f))!;
          table[page] = frame;
          tableMark = [page, 'new'];
          t.snap(
            `Frame ${frame} is free. Page ${page} is read from disk into it, and the page table is updated. A disk is thousands of times slower than memory.`,
            3,
            { ...vars, frame },
          );
        } else {
          frame = known;
          t.snap(
            `The page table, entry ${page}, says: frame ${frame}. This cost one extra memory access.`,
            2,
            { ...vars, frame },
          );
        }
        const out = tlb.length === places ? tlb[places - 1] : null;
        tlb = [{ page, frame }, ...tlb].slice(0, places);
        tlbMark = [page, 'new'];
        t.snap(
          `Remember page ${page} → frame ${frame} in the TLB${out ? `; the entry of page ${out.page}, unused for the longest time, makes room` : ''}.`,
          4,
          { ...vars, frame },
        );
      }
      results[i] = frame * size + offset;
      accesses++;
      t.snap(
        `Physical address = ${frame} · ${size} + ${offset} = ${results[i]}. Now the data itself is read.`,
        5,
        { ...vars, frame, physical: results[i] },
      );
    });
    now = -1;
    split = false;
    tlbMark = tableMark = null;
    const n = addresses.length;
    return t.finish(
      `All ${plural(n, 'address', 'addresses')} translated: ${plural(hits, 'TLB hit')}, ${plural(n - hits, 'TLB miss', 'TLB misses')}, ${plural(faults, 'page fault')}. ${plural(accesses, 'memory access', 'memory accesses')} instead of ${2 * n} without a TLB. Programs often stay on the same page for a while, so even a small TLB helps a lot.`,
      5,
      { physical: results.join(', '), hits, faults, accesses },
    );
  },
};
