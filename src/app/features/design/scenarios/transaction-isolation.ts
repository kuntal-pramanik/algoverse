import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixPanel, SceneTracer, plural } from '../../../ui/scene-view/scene';

type Level = 'ru' | 'rc' | 'rr' | 's';
type Anomaly = 'dirty' | 'lost' | 'nonrepeatable' | 'phantom';
type TxName = 'T1' | 'T2';

const LEVELS: readonly { readonly id: Level; readonly label: string }[] = [
  { id: 'ru', label: 'Read uncommitted' },
  { id: 'rc', label: 'Read committed' },
  { id: 'rr', label: 'Repeatable read (snapshot)' },
  { id: 's', label: 'Serializable' },
];
const ANOMALIES: readonly { readonly id: Anomaly; readonly label: string }[] = [
  { id: 'dirty', label: 'Dirty read' },
  { id: 'lost', label: 'Lost update' },
  { id: 'nonrepeatable', label: 'Non-repeatable read' },
  { id: 'phantom', label: 'Phantom' },
];

const READ_RULE: Record<Level, string> = {
  ru: 'read: the newest version, even one that is not committed',
  rc: 'read: the newest committed version (a fresh snapshot for every statement)',
  rr: 'read: the newest version committed before my snapshot (taken at my first statement)',
  s: 'read: the newest version committed before my snapshot (taken at my first statement)',
};

/** Which anomalies each level lets through (what the run must show). */
export const ALLOWED: Record<Level, readonly Anomaly[]> = {
  ru: ['dirty', 'lost', 'nonrepeatable', 'phantom'],
  rc: ['lost', 'nonrepeatable', 'phantom'],
  rr: ['phantom'],
  s: [],
};

type Locals = Record<string, number>;

type Action =
  | { readonly op: 'read'; readonly row: string; readonly into: string }
  | {
      readonly op: 'update';
      readonly row: string;
      readonly text: string;
      readonly value: (locals: Locals, visible: number) => number;
    }
  | { readonly op: 'count'; readonly key: string; readonly into: string }
  | {
      readonly op: 'insert';
      readonly key: string;
      readonly who: string;
      readonly when: (locals: Locals) => boolean;
    }
  | { readonly op: 'commit' }
  | { readonly op: 'rollback' };

interface Script {
  readonly rows: readonly string[];
  readonly actions: Record<TxName, readonly Action[]>;
  readonly order: readonly TxName[];
  readonly intro: string;
}

const ROOM = 'room 1 at 10:00';

function script(anomaly: Anomaly, start: number): Script {
  switch (anomaly) {
    case 'dirty':
      return {
        rows: ['A', 'B'],
        actions: {
          T1: [
            { op: 'update', row: 'A', text: 'A = A − 30', value: (_, a) => a - 30 },
            { op: 'rollback' },
          ],
          T2: [{ op: 'read', row: 'A', into: 'a' }, { op: 'commit' }],
        },
        order: ['T1', 'T2', 'T1', 'T2'],
        intro: `T1 takes 30 from account A (balance ${start}) but then rolls back. T2 reads A in between. A dirty read means T2 sees money that never really left.`,
      };
    case 'lost':
      return {
        rows: ['A', 'B'],
        actions: {
          T1: [
            { op: 'read', row: 'A', into: 'a' },
            { op: 'update', row: 'A', text: 'A = a + 10', value: (l) => l['a'] + 10 },
            { op: 'commit' },
          ],
          T2: [
            { op: 'read', row: 'A', into: 'a' },
            { op: 'update', row: 'A', text: 'A = a + 20', value: (l) => l['a'] + 20 },
            { op: 'commit' },
          ],
        },
        order: ['T1', 'T2', 'T1', 'T1', 'T2', 'T2'],
        intro: `Two deposits into account A (balance ${start}): T1 adds 10 and T2 adds 20, each by reading A and writing back the sum. The result must be ${start + 30}. A lost update means one deposit disappears.`,
      };
    case 'nonrepeatable':
      return {
        rows: ['A', 'B'],
        actions: {
          T1: [
            { op: 'read', row: 'A', into: 'a' },
            { op: 'read', row: 'A', into: 'again' },
            { op: 'commit' },
          ],
          T2: [
            { op: 'update', row: 'A', text: 'A = A − 30', value: (_, a) => a - 30 },
            { op: 'commit' },
          ],
        },
        order: ['T1', 'T2', 'T2', 'T1', 'T1'],
        intro: `T1 reads account A (balance ${start}) twice, for example once for a check and once for a report. T2 takes 30 from A in between. A non-repeatable read means T1 gets two different answers inside one transaction.`,
      };
    case 'phantom':
      return {
        rows: ['b1'],
        actions: {
          T1: [
            { op: 'count', key: ROOM, into: 'n' },
            { op: 'insert', key: ROOM, who: 'Ann', when: (l) => l['n'] === 0 },
            { op: 'commit' },
          ],
          T2: [
            { op: 'count', key: ROOM, into: 'n' },
            { op: 'insert', key: ROOM, who: 'Bob', when: (l) => l['n'] === 0 },
            { op: 'commit' },
          ],
        },
        order: ['T1', 'T2', 'T1', 'T1', 'T2', 'T2'],
        intro: `Ann (T1) and Bob (T2) both try to book ${ROOM}. Each first counts the bookings for that slot and inserts its own only if there are none. A phantom is a row that matches the search but was not there when it ran – here it leads to a double booking.`,
      };
  }
}

interface Version {
  readonly row: string;
  readonly value: number | string;
  readonly tx: string;
  status: 'active' | 'committed' | 'aborted';
  commitTs: number;
}

interface Tx {
  readonly name: string;
  readonly script: TxName;
  snapshot: number | null;
  status: 'active' | 'committed' | 'aborted';
  readonly locals: Locals;
  readonly reads: Set<string>;
  readonly writes: Set<string>;
  commitTs: number;
  /** Versions this transaction read, to spot dirty reads afterwards. */
  readonly saw: Version[];
  next: number;
}

export const TRANSACTION_ISOLATION: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'transaction-isolation',
  legend: [
    { state: 'active', label: 'Step running now' },
    { state: 'visited', label: 'Committed version' },
    { state: 'frontier', label: 'Uncommitted version' },
    { state: 'found', label: 'Version the read sees' },
    { state: 'swap', label: 'Anomaly' },
    { state: 'removed', label: 'Aborted / rolled back' },
  ],
  fields: [
    { id: 'anomaly', label: 'Anomaly', kind: 'choice', default: 'lost', options: ANOMALIES },
    { id: 'level', label: 'Isolation level', kind: 'select', default: 'rc', options: LEVELS },
    {
      id: 'start',
      label: 'Balance of A at the start',
      kind: 'number',
      default: '100',
      min: 30,
      max: 900,
    },
  ],
  examples: [
    { label: 'Snapshot stops the lost update', values: { anomaly: 'lost', level: 'rr' } },
    { label: 'Phantom gets past snapshots', values: { anomaly: 'phantom', level: 'rr' } },
    { label: 'Serializable stops the phantom', values: { anomaly: 'phantom', level: 's' } },
  ],
  help: 'The database keeps several versions of each row (MVCC). Each transaction runs its steps in the order of the schedule; the isolation level decides which version a read sees and when a transaction must abort.',
  code: (v) => {
    const level = levelOf(v['level']);
    return [
      'run the steps of T1 and T2 in the order of the schedule',
      READ_RULE[level],
      level === 'rr' || level === 's'
        ? 'write: add a new version; abort if someone committed a newer one since my snapshot'
        : 'write: add a new version marked with my transaction (others wait for my commit)',
      level === 's'
        ? 'commit: abort instead if a read/write cycle with another transaction is found'
        : 'commit: my versions become visible to the others',
      'rollback / abort: my versions are thrown away',
      'the application retries an aborted transaction',
    ];
  },
  random: (rand, v) => ({
    ...v,
    anomaly: ANOMALIES[randomInt(rand, 0, 3)].id,
    level: LEVELS[randomInt(rand, 0, 3)].id,
    start: String(randomInt(rand, 3, 90) * 10),
  }),
  run: (v) => {
    const level = levelOf(v['level']);
    const anomaly = anomalyOf(v['anomaly']);
    const start = parseOneInt(v['start'], 'the starting balance', 30, 900);
    const s = script(anomaly, start);
    const levelName = LEVELS.find((l) => l.id === level)?.label ?? level;
    const snapshotLevel = level === 'rr' || level === 's';

    let ts = 0;
    const versions: Version[] = [];
    const rows: string[] = [...s.rows];
    const rowName: Record<string, string> = { A: 'A', B: 'B', b1: 'booking 1' };
    const keyOf: Record<string, string> = { b1: 'room 2 at 10:00' };
    if (anomaly === 'phantom')
      versions.push({
        row: 'b1',
        value: 'room 2 · Eve',
        tx: 'T0',
        status: 'committed',
        commitTs: 0,
      });
    else
      versions.push(
        { row: 'A', value: start, tx: 'T0', status: 'committed', commitTs: 0 },
        { row: 'B', value: 50, tx: 'T0', status: 'committed', commitTs: 0 },
      );

    const txs: Tx[] = [];
    const newTx = (name: string, from: TxName): Tx => {
      const tx: Tx = {
        name,
        script: from,
        snapshot: null,
        status: 'active',
        locals: {},
        reads: new Set(),
        writes: new Set(),
        commitTs: 0,
        saw: [],
        next: 0,
      };
      txs.push(tx);
      return tx;
    };
    /** Schedule rows: one per transaction (retries get their own). */
    const sched: { tx: string; col: number; text: string; state?: VisualState }[] = [];
    let col = 0;
    let focusVersion: Version | null = null;
    let badVersion: Version | null = null;
    let current = -1;

    const visible = (tx: Tx, row: string): Version | undefined => {
      const all = versions.filter((x) => x.row === row && x.status !== 'aborted');
      const own = all.filter((x) => x.tx === tx.name).at(-1);
      if (own) return own;
      if (level === 'ru') return all.at(-1);
      const committed = all.filter((x) => x.status === 'committed');
      if (level === 'rc') return committed.at(-1);
      return committed.filter((x) => x.commitTs <= (tx.snapshot ?? ts)).at(-1);
    };
    const begin = (tx: Tx): string => {
      if (tx.snapshot !== null) return '';
      tx.snapshot = ts;
      return snapshotLevel
        ? ` (${tx.name} takes its snapshot now: it will see what was committed up to time ${ts}.)`
        : '';
    };
    const rowLabel = (row: string) => rowName[row] ?? row;

    const t = new SceneTracer(() => {
      const names = [...new Set(['T1', 'T2', ...txs.map((x) => x.name)])];
      const width = Math.max(1, col, s.order.length);
      /** The part of the schedule that has not run yet, shown faded. */
      const planned = (name: string, c: number): string => {
        if (c >= s.order.length || s.order[c] !== name) return '';
        const k = s.order.slice(0, c).filter((who) => who === name).length;
        return short(s.actions[name as TxName][k]);
      };
      const schedule: MatrixPanel = {
        kind: 'matrix',
        label: `schedule (${levelName.toLowerCase()})`,
        rowHeaders: names,
        colHeaders: Array.from({ length: width }, (_, c) => String(c + 1)),
        cellSize: 92,
        rows: names.map((name) =>
          Array.from({ length: width }, (_, c) => {
            const e = sched.find((x) => x.tx === name && x.col === c);
            if (e) return { value: e.text, state: c === current ? 'active' : e.state };
            const p = planned(name, c);
            return { value: p, state: 'muted' as VisualState };
          }),
        ),
      };
      const perRow = rows.map((r) => versions.filter((x) => x.row === r));
      const vcols = Math.max(1, ...perRow.map((p) => p.length));
      const chains: MatrixPanel = {
        kind: 'matrix',
        label: 'versions of each row (oldest → newest)',
        rowHeaders: rows.map(rowLabel),
        cellSize: 112,
        rows: perRow.map((list) =>
          Array.from({ length: vcols }, (_, c) => {
            const x = list[c];
            if (!x) return { value: '', state: 'muted' as VisualState };
            const status =
              x.status === 'committed'
                ? `${x.tx} ✓ t${x.commitTs}`
                : x.status === 'aborted'
                  ? `${x.tx} ✗`
                  : `${x.tx} uncommitted`;
            return {
              value: x.value,
              sub: status,
              state:
                x === badVersion
                  ? 'swap'
                  : x === focusVersion
                    ? 'found'
                    : x.status === 'aborted'
                      ? 'removed'
                      : x.status === 'active'
                        ? 'frontier'
                        : 'visited',
            };
          }),
        ),
      };
      return {
        chips: [
          { label: 'level', value: levelName },
          { label: 'time', value: ts },
          ...txs.map((x) => ({
            label: x.name,
            value: `${x.status}${x.snapshot !== null && snapshotLevel ? ` · snapshot t${x.snapshot}` : ''}`,
          })),
        ],
        panels: [schedule, chains],
      };
    });

    t.snap(
      `Goal: run two transactions at the same time on a tiny table and see which anomaly the isolation level lets through. ${s.intro} Level: ${levelName}.`,
      -1,
      { level: levelName, anomaly: ANOMALIES.find((a) => a.id === anomaly)?.label ?? anomaly },
    );

    let retried = '';
    const vars = (tx: Tx): Record<string, string | number> => ({
      tx: tx.name,
      ...Object.fromEntries(Object.entries(tx.locals).map(([k, x]) => [`${tx.name}.${k}`, x])),
      time: ts,
    });

    /** Runs the next action of `tx`; returns false when the transaction is over. */
    const step = (tx: Tx): void => {
      const a = s.actions[tx.script][tx.next++];
      const at = col++;
      current = at;
      focusVersion = null;
      badVersion = null;
      const record = (text: string, state?: VisualState) =>
        sched.push({ tx: tx.name, col: at, text, state });
      if (a.op === 'read') {
        const pre = begin(tx);
        const ver = visible(tx, a.row);
        const value = Number(ver?.value ?? 0);
        tx.locals[a.into] = value;
        tx.reads.add(a.row);
        if (ver) tx.saw.push(ver);
        focusVersion = ver ?? null;
        const others = versions.filter(
          (x) => x.row === a.row && x !== ver && x.status !== 'aborted' && x.tx !== tx.name,
        );
        const newer = others.filter((x) => versions.indexOf(x) > versions.indexOf(ver as Version));
        let why: string;
        if (ver && ver.status === 'active' && ver.tx !== tx.name) {
          badVersion = ver;
          why = `Read uncommitted shows the newest version even though ${ver.tx} has not committed it.`;
        } else if (newer.length) {
          const nx = newer[0];
          why =
            nx.status === 'active'
              ? `${nx.tx}'s ${nx.value} is not committed yet, so ${tx.name} skips it.`
              : `${nx.tx} committed ${nx.value} at time ${nx.commitTs}, after ${tx.name}'s snapshot (time ${tx.snapshot}), so ${tx.name} still sees the old version.`;
        } else why = `It is the newest ${level === 'ru' ? '' : 'committed '}version.`;
        if (a.into === 'again' && tx.locals['again'] !== tx.locals['a']) badVersion = ver ?? null;
        record(`read ${a.row} → ${value}`, badVersion ? 'swap' : undefined);
        t.snap(
          `${tx.name} reads ${a.row} and gets ${value}.${pre} ${why}${
            a.into === 'again'
              ? tx.locals['again'] === tx.locals['a']
                ? ` Same as its first read (${tx.locals['a']}): the read is repeatable.`
                : ` Its first read said ${tx.locals['a']}: a non-repeatable read!`
              : ''
          }`,
          1,
          vars(tx),
        );
        return;
      }
      if (a.op === 'count') {
        const pre = begin(tx);
        const ids = rows.filter((r) => {
          const ver = visible(tx, r);
          return ver && keyOf[r] === a.key;
        });
        tx.locals[a.into] = ids.length;
        tx.reads.add(a.key);
        const hidden = rows.filter(
          (r) =>
            keyOf[r] === a.key &&
            !ids.includes(r) &&
            versions.some((x) => x.row === r && x.status !== 'aborted'),
        );
        record(`count → ${ids.length}`);
        t.snap(
          `${tx.name} counts the bookings for ${a.key} and finds ${ids.length}.${pre} ${
            hidden.length
              ? `${hidden.map(rowLabel).join(', ')} also matches, but it is not visible to ${tx.name} at ${levelName.toLowerCase()} – a phantom.`
              : ids.length
                ? 'The slot is taken.'
                : 'The slot looks free.'
          }`,
          1,
          vars(tx),
        );
        return;
      }
      if (a.op === 'insert') {
        if (!a.when(tx.locals)) {
          record('no booking');
          t.snap(
            `${tx.name} saw ${plural(tx.locals['n'], 'booking')} for ${a.key}, so ${a.who} does not book it and picks another slot.`,
            2,
            vars(tx),
          );
          return;
        }
        const row = `b${rows.length + 1}`;
        rows.push(row);
        rowName[row] = `booking ${rows.length}`;
        keyOf[row] = a.key;
        const ver: Version = {
          row,
          value: `room 1 · ${a.who}`,
          tx: tx.name,
          status: 'active',
          commitTs: 0,
        };
        versions.push(ver);
        tx.writes.add(a.key);
        focusVersion = ver;
        record(`insert ${a.who}`);
        t.snap(
          `${tx.name} saw no booking, so it inserts ${a.who}'s booking for ${a.key} as a new row. It is a brand-new row, so it conflicts with no existing version – nothing stops it here.`,
          2,
          vars(tx),
        );
        return;
      }
      if (a.op === 'update') {
        const pre = begin(tx);
        const cur = visible(tx, a.row);
        const base = Number(cur?.value ?? 0);
        const value = a.value(tx.locals, base);
        const newestCommitted = versions
          .filter((x) => x.row === a.row && x.status === 'committed')
          .at(-1);
        if (
          snapshotLevel &&
          newestCommitted &&
          newestCommitted.tx !== tx.name &&
          newestCommitted.commitTs > (tx.snapshot ?? 0)
        ) {
          badVersion = newestCommitted;
          record(`${a.text} ✗`, 'removed');
          abort(tx);
          t.snap(
            `${tx.name} wants to write ${a.text} = ${value}, but ${newestCommitted.tx} committed a newer version of ${a.row} (${newestCommitted.value}, time ${newestCommitted.commitTs}) after ${tx.name}'s snapshot (time ${tx.snapshot}). Overwriting it would lose that change, so first committer wins: ${tx.name} is aborted.${pre}`,
            2,
            vars(tx),
          );
          return;
        }
        const overwrites =
          a.text.includes('a +') &&
          newestCommitted !== undefined &&
          newestCommitted.tx !== tx.name &&
          Number(newestCommitted.value) !== tx.locals['a'];
        const ver: Version = { row: a.row, value, tx: tx.name, status: 'active', commitTs: 0 };
        versions.push(ver);
        tx.writes.add(a.row);
        focusVersion = ver;
        if (overwrites) badVersion = ver;
        record(`${a.text} → ${value}`, overwrites ? 'swap' : undefined);
        t.snap(
          `${tx.name} writes ${a.text}${a.text.includes('a +') ? ` = ${tx.locals['a']} + ${value - tx.locals['a']}` : ` = ${base} − ${base - value}`} = ${value}. It adds a new, uncommitted version of ${a.row}; the old ones stay for readers that still need them.${pre}${overwrites ? ` But ${newestCommitted?.tx} has already committed ${newestCommitted?.value}, and ${tx.name} computed its value from the ${tx.locals['a']} it read before – that change will be overwritten.` : ''}`,
          2,
          vars(tx),
        );
        return;
      }
      if (a.op === 'rollback') {
        record('rollback', 'removed');
        abort(tx);
        t.snap(
          `${tx.name} rolls back. Its versions are marked aborted, so ${tx.name === 'T1' ? 'the 30 never left A' : 'nothing of it remains'}.${
            txs.some((o) => o !== tx && o.saw.some((x) => x.tx === tx.name))
              ? ` But ${txs
                  .filter((o) => o !== tx && o.saw.some((x) => x.tx === tx.name))
                  .map((o) => o.name)
                  .join(', ')} already read a value from it – a dirty read!`
              : ''
          }`,
          4,
          vars(tx),
        );
        return;
      }
      // commit
      if (level === 's') {
        const cycle = txs.find(
          (u) =>
            u !== tx &&
            u.status === 'committed' &&
            u.commitTs > (tx.snapshot ?? 0) &&
            [...u.writes].some((k) => tx.reads.has(k)) &&
            [...tx.writes].some((k) => u.reads.has(k)),
        );
        if (cycle) {
          record('commit ✗', 'removed');
          abort(tx);
          t.snap(
            `${tx.name} tries to commit, but the database finds a cycle: ${tx.name} read ${[...tx.reads].join(', ')} without seeing ${cycle.name}'s write, and ${cycle.name} read it without seeing ${tx.name}'s write. No serial order explains both, so serializable aborts ${tx.name}.`,
            3,
            vars(tx),
          );
          return;
        }
      }
      ts += 1;
      tx.status = 'committed';
      tx.commitTs = ts;
      for (const x of versions)
        if (x.tx === tx.name && x.status === 'active') {
          x.status = 'committed';
          x.commitTs = ts;
        }
      record('commit', 'visited');
      t.snap(
        `${tx.name} commits at time ${ts}. ${tx.writes.size ? `${snapshotLevel ? 'Its new versions become visible to transactions that take their snapshot after this.' : 'Its new versions become visible to every statement that starts after this.'}` : 'It wrote nothing, so there is nothing to publish.'}`,
        3,
        vars(tx),
      );
    };
    function abort(tx: Tx): void {
      tx.status = 'aborted';
      for (const x of versions) if (x.tx === tx.name && x.status === 'active') x.status = 'aborted';
    }

    const live: Record<TxName, Tx> = { T1: newTx('T1', 'T1'), T2: newTx('T2', 'T2') };
    for (const who of s.order) {
      const tx = live[who];
      if (tx.status === 'aborted') {
        // its remaining steps are skipped
        tx.next++;
        sched.push({ tx: tx.name, col: col++, text: '(skipped)', state: 'removed' });
        continue;
      }
      step(tx);
    }
    current = -1;
    // the application retries what was aborted by the database (not a rollback it asked for)
    for (const who of ['T1', 'T2'] as const) {
      const tx = live[who];
      const asked = s.actions[who].some((a) => a.op === 'rollback');
      if (tx.status !== 'aborted' || asked) continue;
      const again = newTx(`${who}′`, who);
      retried = again.name;
      t.snap(
        `${tx.name} was aborted by the database, not by its own choice, so the application simply runs it again as ${again.name}, now after ${who === 'T1' ? 'T2' : 'T1'} has finished.`,
        5,
        { retry: again.name },
      );
      while (again.next < s.actions[who].length && again.status === 'active') step(again);
    }
    current = -1;
    focusVersion = null;

    // what happened?
    let happened: boolean;
    let detail: string;
    const committedValue = (row: string) =>
      versions.filter((x) => x.row === row && x.status === 'committed').at(-1)?.value;
    if (anomaly === 'dirty') {
      const t2 = live.T2;
      const dirty = t2.saw.find((x) => x.status === 'aborted');
      happened = !!dirty;
      detail = happened
        ? `T2 read A = ${dirty?.value}, a value that was rolled back and never existed for anyone else.`
        : `T2 read A = ${t2.locals['a']}, the committed balance; T1's uncommitted ${start - 30} was never visible.`;
    } else if (anomaly === 'lost') {
      const final = Number(committedValue('A'));
      happened = final !== start + 30;
      detail = happened
        ? `A ends at ${final} instead of ${start} + 10 + 20 = ${start + 30}: ${final === start + 20 ? "T1's +10" : "T2's +20"} was overwritten.`
        : `A ends at ${final} = ${start} + 10 + 20: both deposits count${retried ? `, thanks to the abort and the retry ${retried}` : ''}.`;
    } else if (anomaly === 'nonrepeatable') {
      const t1 = live.T1;
      happened = t1.locals['a'] !== t1.locals['again'];
      detail = happened
        ? `T1 read A twice and got ${t1.locals['a']} and then ${t1.locals['again']}.`
        : `T1 read A = ${t1.locals['a']} both times; T2's change is only visible to transactions that start later.`;
    } else {
      const booked = rows.filter(
        (r) => keyOf[r] === ROOM && versions.some((x) => x.row === r && x.status === 'committed'),
      );
      happened = booked.length > 1;
      detail = happened
        ? `Room 1 at 10:00 is booked ${booked.length} times: neither transaction could see the other's new row.`
        : `Room 1 at 10:00 is booked once: the second booking was ${retried ? `aborted, and the retry ${retried} saw the slot taken` : 'refused'}.`;
    }

    return t.finish(
      `${happened ? 'Anomaly!' : 'Prevented.'} ${detail} ${
        happened
          ? `${levelName} does not prevent ${anomalyName(anomaly).toLowerCase()}s.`
          : `${levelName} prevents ${anomalyName(anomaly).toLowerCase()}s.`
      } Overall it lets through: ${ALLOWED[level].map(anomalyName).join(', ').toLowerCase() || 'none of the four'}.`,
      -1,
      {
        anomaly: happened ? 'happened' : 'prevented',
        aborted: txs.filter((x) => x.status === 'aborted').length,
        retried: retried || 'none',
        ...(anomaly === 'phantom' ? {} : { A: String(committedValue('A')) }),
      },
    );
  },
};

function short(a: Action | undefined): string {
  if (!a) return '';
  switch (a.op) {
    case 'read':
      return `read ${a.row}`;
    case 'update':
      return a.text;
    case 'count':
      return 'count';
    case 'insert':
      return `insert ${a.who}`;
    default:
      return a.op;
  }
}

function levelOf(text: string | undefined): Level {
  return LEVELS.find((l) => l.id === text)?.id ?? 'rc';
}

function anomalyOf(text: string | undefined): Anomaly {
  return ANOMALIES.find((a) => a.id === text)?.id ?? 'lost';
}

const anomalyName = (a: Anomaly): string => ANOMALIES.find((x) => x.id === a)?.label ?? a;
