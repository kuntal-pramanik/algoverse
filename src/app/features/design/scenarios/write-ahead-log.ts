import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';

type Page = 'A' | 'B' | 'C';
const PAGES: readonly Page[] = ['A', 'B', 'C'];
const START: Record<Page, number> = { A: 100, B: 50, C: 20 };

const CODE_WAL = [
  'update: append (tx, page, old, new) to the log buffer; change the page in memory',
  'commit: append COMMIT and flush the log to disk – now the transaction is durable',
  'before a dirty page goes to disk, flush the log up to its last record (the WAL rule)',
  'checkpoint: write every dirty page to disk, then log CHECKPOINT',
  'crash: memory is lost; the disk pages and the flushed log survive',
  'recovery, redo: repeat the updates of committed transactions (from the checkpoint)',
  'recovery, undo: put back the old values of transactions without COMMIT',
];
const CODE_NONE = [
  'update: change the page in memory',
  'commit: write every changed page to disk, one at a time',
  'a full buffer may write a dirty page to disk at any time',
  'crash: memory is lost; only the disk survives',
  'restart: nothing records what was half done',
];

interface Update {
  readonly tx: 'T1' | 'T2';
  readonly page: Page;
  readonly old: number;
  readonly value: number;
}
const UPDATES: readonly Update[] = [
  { tx: 'T1', page: 'A', old: 100, value: 70 },
  { tx: 'T1', page: 'B', old: 50, value: 80 },
  { tx: 'T2', page: 'C', old: 20, value: 25 },
  { tx: 'T2', page: 'A', old: 70, value: 60 },
];

type Step =
  | { readonly kind: 'update'; readonly u: Update }
  | { readonly kind: 'commit'; readonly tx: 'T1' | 'T2'; readonly pages?: readonly Page[] }
  | { readonly kind: 'flush'; readonly page: Page; readonly why: string }
  | { readonly kind: 'checkpoint' };

interface LogRecord {
  readonly lsn: number;
  readonly tx: string;
  readonly text: string;
  readonly u?: Update;
  readonly commit?: string;
  readonly checkpoint?: boolean;
}

/** The steps of the run: T1 moves 30 from A to B, T2 adds 5 to C and takes 10 from A. */
export function stepsOf(wal: boolean, checkpoint: boolean): Step[] {
  const [a1, b1, c2, a2] = UPDATES;
  if (!wal)
    return [
      { kind: 'update', u: a1 },
      { kind: 'update', u: b1 },
      { kind: 'flush', page: 'A', why: 'T1 starts its commit with page A' },
      { kind: 'commit', tx: 'T1', pages: ['B'] },
      { kind: 'update', u: c2 },
      { kind: 'flush', page: 'C', why: 'the buffer is full and evicts page C' },
      { kind: 'update', u: a2 },
      { kind: 'commit', tx: 'T2', pages: ['A'] },
    ];
  return [
    { kind: 'update', u: a1 },
    { kind: 'update', u: b1 },
    { kind: 'commit', tx: 'T1' },
    ...(checkpoint ? [{ kind: 'checkpoint' } as const] : []),
    { kind: 'update', u: c2 },
    { kind: 'flush', page: 'C', why: 'the buffer is full and evicts page C' },
    { kind: 'update', u: a2 },
    { kind: 'commit', tx: 'T2' },
    { kind: 'flush', page: 'A', why: 'the background writer saves page A' },
  ];
}

/** Pages as they must be after recovery: the updates of committed transactions only. */
export function expected(committed: ReadonlySet<string>): Record<Page, number> {
  const out = { ...START };
  for (const u of UPDATES) if (committed.has(u.tx)) out[u.page] = u.value;
  return out;
}

export const WRITE_AHEAD_LOG: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'write-ahead-log',
  legend: [
    { state: 'frontier', label: 'Only in memory (lost in a crash)' },
    { state: 'visited', label: 'On disk' },
    { state: 'new', label: 'Just written' },
    { state: 'found', label: 'Redone / correct' },
    { state: 'swap', label: 'Undone' },
    { state: 'removed', label: 'Lost / wrong' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Database',
      kind: 'choice',
      default: 'wal',
      options: [
        { id: 'wal', label: 'With write-ahead log' },
        { id: 'none', label: 'Without log' },
      ],
    },
    { id: 'crash', label: 'Power fails after step', kind: 'number', default: '6', min: 0, max: 9 },
    {
      id: 'checkpoint',
      label: 'Checkpoint after T1',
      kind: 'choice',
      default: 'off',
      options: [
        { id: 'off', label: 'No' },
        { id: 'on', label: 'Yes' },
      ],
    },
  ],
  examples: [
    { label: 'No log: crash inside a commit', values: { mode: 'none', crash: '3' } },
    { label: 'Log: crash before T1 commits', values: { mode: 'wal', crash: '2' } },
    { label: 'Checkpoint shortens redo', values: { mode: 'wal', crash: '9', checkpoint: 'on' } },
  ],
  help: 'Pages A = 100, B = 50, C = 20 start on disk. T1 moves 30 from A to B; T2 adds 5 to C and takes 10 from A. Memory (the buffer pool and the log buffer) is lost when the power fails; the disk survives.',
  code: (v) => (v['mode'] === 'none' ? CODE_NONE : CODE_WAL),
  random: (rand, v) => ({
    ...v,
    crash: String(randomInt(rand, 0, 9)),
    checkpoint: rand() < 0.5 ? 'on' : 'off',
  }),
  run: (v) => {
    const wal = v['mode'] !== 'none';
    const ckpt = wal && v['checkpoint'] === 'on';
    const crashAt = parseOneInt(v['crash'], 'the step after which the power fails', 0, 9);
    const steps = stepsOf(wal, ckpt);
    const k = Math.min(crashAt, steps.length);

    const disk: Record<Page, number> = { ...START };
    const memory: Partial<Record<Page, number>> = {};
    const dirty = new Set<Page>();
    const log: LogRecord[] = [];
    let flushed = 0;
    let down = false;
    let fresh: string[] = [];
    let marks: Record<number, VisualState> = {};
    let verdict: Record<Page, boolean> | null = null;
    const committed = new Set<string>();

    const t = new SceneTracer(() => ({
      chips: [
        { label: 'power', value: down ? 'failed' : 'on' },
        { label: 'committed', value: [...committed].join(', ') || 'none' },
        ...(wal ? [{ label: 'log on disk', value: `${flushed} of ${log.length}` }] : []),
      ],
      panels: [
        ...(wal
          ? [
              matrixPanel(
                'write-ahead log',
                log.length
                  ? log.map((r) => [r.tx, r.text, r.lsn <= flushed ? 'disk' : 'memory'])
                  : [['', 'empty', '']],
                (row) => {
                  const r = log[row];
                  if (!r) return 'muted';
                  if (marks[r.lsn]) return marks[r.lsn];
                  if (fresh.includes(`log${r.lsn}`)) return 'new';
                  return r.lsn <= flushed ? 'visited' : 'frontier';
                },
                {
                  rows: log.length ? log.map((r) => `LSN ${r.lsn}`) : ['–'],
                  cols: ['tx', 'record', 'kept in'],
                  cellSize: 96,
                },
              ),
            ]
          : []),
        matrixPanel(
          'pages',
          [PAGES.map((p) => (down ? '–' : (memory[p] ?? '·'))), PAGES.map((p) => disk[p])],
          (r, c) => {
            const p = PAGES[c];
            if (r === 0) {
              if (down || memory[p] === undefined) return 'muted';
              if (fresh.includes(`mem${p}`)) return 'new';
              return dirty.has(p) ? 'frontier' : 'visited';
            }
            if (verdict) return verdict[p] ? 'found' : 'removed';
            if (fresh.includes(`disk${p}`)) return 'new';
            return 'visited';
          },
          { rows: ['memory (buffer)', 'disk'], cols: PAGES.map((p) => `page ${p}`), cellSize: 64 },
        ),
      ],
    }));

    const append = (r: Omit<LogRecord, 'lsn'>): LogRecord => {
      const rec = { ...r, lsn: log.length + 1 };
      log.push(rec);
      fresh.push(`log${rec.lsn}`);
      return rec;
    };
    const flushLog = (upTo: number): number => {
      const before = flushed;
      flushed = Math.max(flushed, upTo);
      return flushed - before;
    };
    const writePage = (p: Page): void => {
      disk[p] = memory[p] ?? disk[p];
      dirty.delete(p);
      fresh.push(`disk${p}`);
    };
    const lastLsnOf = (p: Page) =>
      Math.max(0, ...log.filter((r) => r.u?.page === p).map((r) => r.lsn));

    t.snap(
      `Goal: change data so that a power failure at any moment leaves the database correct – every committed transaction fully there, every other one fully gone. ${
        wal
          ? 'The trick: before changing a page on disk, write what you are about to do into a log on disk. After a crash the log says what to repeat and what to take back.'
          : 'This database has no log: pages are changed in memory and written to disk one at a time.'
      }`,
      -1,
      { A: disk.A, B: disk.B, C: disk.C, 'A + B': disk.A + disk.B },
    );

    steps.slice(0, k).forEach((s, i) => {
      fresh = [];
      const nr = `Step ${i + 1}`;
      if (s.kind === 'update') {
        const { tx, page, old, value } = s.u;
        if (memory[page] === undefined) memory[page] = disk[page];
        memory[page] = value;
        dirty.add(page);
        fresh.push(`mem${page}`);
        if (wal) {
          const rec = append({ tx, text: `${page} ${old}→${value}`, u: s.u });
          t.snap(
            `${nr}: ${tx} changes page ${page} from ${old} to ${value}. First the record LSN ${rec.lsn} (${tx}: ${page} ${old} → ${value}) goes into the log buffer, then page ${page} is changed in memory. Neither is on disk yet.`,
            0,
            { step: i + 1, lsn: rec.lsn, page, old, new: value },
          );
        } else
          t.snap(
            `${nr}: ${tx} changes page ${page} from ${old} to ${value} in memory. The disk still says ${disk[page]}.`,
            0,
            { step: i + 1, page, old, new: value },
          );
        return;
      }
      if (s.kind === 'commit') {
        if (wal) {
          const rec = append({ tx: s.tx, text: 'COMMIT', commit: s.tx });
          const n = flushLog(rec.lsn);
          committed.add(s.tx);
          t.snap(
            `${nr}: ${s.tx} commits. COMMIT goes into the log as LSN ${rec.lsn}, and the log is flushed: ${plural(n, 'record')} reach the disk in one sequential write. From now on ${s.tx} survives any crash, although its data pages are still only in memory.`,
            1,
            { step: i + 1, lsn: rec.lsn, flushed: n },
          );
        } else {
          const pages = s.pages ?? [];
          pages.forEach(writePage);
          committed.add(s.tx);
          t.snap(
            `${nr}: ${s.tx} commits by writing page ${pages.join(', ')} to disk (${pages.map((p) => `${p} = ${disk[p]}`).join(', ')}). Only now is ${s.tx} complete on disk.`,
            1,
            { step: i + 1, committed: s.tx },
          );
        }
        return;
      }
      if (s.kind === 'checkpoint') {
        const pages = [...dirty];
        pages.forEach(writePage);
        const rec = append({ tx: '–', text: 'CHECKPOINT', checkpoint: true });
        flushLog(rec.lsn);
        t.snap(
          `${nr}: checkpoint. The dirty pages ${pages.join(', ') || '(none)'} are written to disk, then CHECKPOINT is logged as LSN ${rec.lsn}. Everything before it is safely on disk, so recovery can start here.`,
          3,
          { step: i + 1, lsn: rec.lsn, written: pages.length },
        );
        return;
      }
      // a data page goes to disk before its transaction commits (or after, in the background)
      const p = s.page;
      if (wal) {
        const need = lastLsnOf(p);
        const n = flushLog(need);
        writePage(p);
        t.snap(
          `${nr}: ${s.why}. WAL rule: the log must reach the disk first, up to LSN ${need}, the last record that touched ${p}${n ? ` – ${plural(n, 'record')} flushed now` : ' – already there'}. Then page ${p} = ${disk[p]} is written. ${
            committed.has(log.filter((r) => r.u?.page === p).at(-1)?.tx ?? '')
              ? 'Its transaction has already committed.'
              : 'Its new value is not committed yet, but the log on disk holds the old value, so it can be undone.'
          }`,
          2,
          { step: i + 1, 'log flushed to': flushed, page: p, value: disk[p] },
        );
      } else {
        writePage(p);
        const uncommitted =
          !s.why.startsWith('T1 starts') &&
          UPDATES.some((u) => u.page === p && memory[p] === u.value && !committed.has(u.tx));
        t.snap(
          `${nr}: ${s.why}, so page ${p} = ${disk[p]} is written to disk${uncommitted ? ' – a value of a transaction that has not committed, with nothing on disk to say what it was before' : ''}.`,
          s.why.startsWith('T1 starts') ? 1 : 2,
          { step: i + 1, page: p, value: disk[p] },
        );
      }
    });

    // crash
    fresh = [];
    down = true;
    const lostRecords = log.filter((r) => r.lsn > flushed);
    lostRecords.forEach((r) => (marks[r.lsn] = 'removed'));
    t.snap(
      `${k < steps.length ? `The power fails after step ${k} of ${steps.length}!` : `All ${steps.length} steps are done – and then the power fails.`} Memory is wiped: ${
        Object.keys(memory).length
          ? `the pages in the buffer (${PAGES.filter((p) => memory[p] !== undefined)
              .map((p) => `${p} = ${memory[p]}`)
              .join(', ')})`
          : 'nothing was in the buffer'
      }${wal ? `${lostRecords.length ? ` and ${plural(lostRecords.length, 'log record')} not yet flushed` : ''}` : ''}. The disk holds A = ${disk.A}, B = ${disk.B}, C = ${disk.C}.`,
      wal ? 4 : 3,
      { A: disk.A, B: disk.B, C: disk.C, 'A + B': disk.A + disk.B },
    );
    for (const p of PAGES) delete memory[p];
    dirty.clear();
    log.splice(flushed);
    marks = {};
    down = false;

    // what survived
    const durable = new Set(
      wal ? log.filter((r) => r.commit).map((r) => r.commit as string) : committed,
    );
    if (!wal) {
      // without a log, "committed" means: all of its pages had reached the disk
      durable.clear();
      if (k >= 4) durable.add('T1');
      if (k >= 8) durable.add('T2');
    }
    const want = expected(durable);
    let redone = 0;
    let undone = 0;

    if (wal) {
      const start = Math.max(0, ...log.filter((r) => r.checkpoint).map((r) => r.lsn));
      const losers = [...new Set(log.filter((r) => r.u && !durable.has(r.tx)).map((r) => r.tx))];
      t.snap(
        `Restart. Read the log from the disk: ${plural(log.length, 'record')}. Committed: ${[...durable].join(', ') || 'none'}; without COMMIT: ${losers.join(', ') || 'none'}.${start ? ` The last checkpoint is LSN ${start}, so redo starts after it.` : ' There is no checkpoint, so redo starts at the beginning.'}`,
        5,
        {
          records: log.length,
          committed: [...durable].join(', ') || 'none',
          'redo from': start + 1,
        },
      );
      for (const r of log)
        if (r.u && r.lsn > start && durable.has(r.tx)) {
          const was = disk[r.u.page];
          disk[r.u.page] = r.u.value;
          marks = { [r.lsn]: 'found' };
          fresh = [`disk${r.u.page}`];
          redone++;
          t.snap(
            `Redo LSN ${r.lsn}: ${r.tx} committed, so page ${r.u.page} must hold ${r.u.value}. ${was === r.u.value ? `It already does – writing the new value again does no harm.` : `The disk says ${was}, so it is set to ${r.u.value}.`}`,
            5,
            { lsn: r.lsn, page: r.u.page, before: was, after: r.u.value },
          );
        }
      for (const r of [...log].reverse())
        if (r.u && !durable.has(r.tx)) {
          const was = disk[r.u.page];
          disk[r.u.page] = r.u.old;
          marks = { [r.lsn]: 'swap' };
          fresh = [`disk${r.u.page}`];
          undone++;
          t.snap(
            `Undo LSN ${r.lsn}: ${r.tx} never committed, so its change to ${r.u.page} is taken back – newest first. ${was === r.u.old ? `The disk already has the old value ${r.u.old}.` : `The disk says ${was}; the log gives the old value ${r.u.old}.`}`,
            6,
            { lsn: r.lsn, page: r.u.page, before: was, after: r.u.old },
          );
        }
      marks = {};
      fresh = [];
    }

    verdict = { A: disk.A === want.A, B: disk.B === want.B, C: disk.C === want.C };
    const ok = PAGES.every((p) => verdict?.[p]);
    const wrong = PAGES.filter((p) => !verdict?.[p]);
    if (!wal)
      t.snap(
        `Restart without a log: the disk shows A = ${disk.A}, B = ${disk.B}, C = ${disk.C}. ${
          ok
            ? 'By luck it matches the committed transactions.'
            : `It should be A = ${want.A}, B = ${want.B}, C = ${want.C} (${[...durable].join(' and ') || 'nothing'} committed). ${wrong.map((p) => `${p} is ${disk[p]} instead of ${want[p]}`).join(', ')} – and nothing records what to repair.`
        }${disk.A + disk.B !== want.A + want.B ? ` A + B = ${disk.A + disk.B} instead of ${want.A + want.B}: ${Math.abs(disk.A + disk.B - want.A - want.B)} ${disk.A + disk.B > want.A + want.B ? 'appeared from nowhere' : 'vanished'}.` : ''}`,
        4,
        { A: disk.A, B: disk.B, C: disk.C, correct: ok ? 'yes' : 'no' },
      );

    return t.finish(
      wal
        ? `Recovered: A = ${disk.A}, B = ${disk.B}, C = ${disk.C} – exactly the committed transactions (${[...durable].join(', ') || 'none'}). ${plural(redone, 'update')} redone, ${plural(undone, 'update')} undone${ckpt && log.some((r) => r.checkpoint) ? '; the checkpoint let redo skip T1' : ''}. A commit cost one sequential log flush instead of writing every page.`
        : ok
          ? `This time the disk happens to be correct (A = ${disk.A}, B = ${disk.B}, C = ${disk.C}), but only because of where the crash fell. Move the crash to step 3 or 6.`
          : `Damaged: ${wrong.map((p) => `${p} = ${disk[p]} (should be ${want[p]})`).join(', ')}. Without a log a crash halfway through leaves half-done changes that nobody can find or undo.`,
      wal ? 6 : 4,
      {
        A: disk.A,
        B: disk.B,
        C: disk.C,
        correct: ok ? 'yes' : 'no',
        committed: [...durable].join(', ') || 'none',
        redone,
        undone,
      },
    );
  },
};
