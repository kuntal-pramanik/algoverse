import { AlgorithmScenario, defaultsOf } from '../../../layout/scenario-page/scenario';
import { seededRandom } from '../../../shared/random/seeded-random';
import { BANKERS } from './bankers';
import { BELADY } from './belady';
import { BUDDY_ALLOCATOR } from './buddy-allocator';
import { DEADLOCK_DETECTION } from './deadlock-detection';
import { DINING_PHILOSOPHERS } from './dining-philosophers';
import { DISK_POLICIES, DISK_SCHEDULING, DiskPolicy, distance, planMoves } from './disk-scheduling';
import { FAIR_SCHEDULER, redBlack } from './fair-scheduler';
import { FCFS } from './fcfs';
import { FEEDBACK_QUEUE } from './feedback-queue';
import { FILE_ALLOCATION } from './file-allocation';
import { JOURNALING } from './journaling';
import { MEMORY_FIT } from './memory-fit';
import { PAGE_TABLES } from './page-tables';
import { countFaults, PAGE_POLICIES, parseRefs, randomRefs, runPaging } from './paging';
import { PETERSON } from './peterson';
import { byPriority, fcfs, roundRobin, sjf, srtf } from './policies';
import { PRODUCER_CONSUMER } from './producer-consumer';
import { ORDERS, RACE_CONDITION, resultOf } from './race-condition';
import { parityDisk, RAID } from './raid';
import { READERS_WRITERS } from './readers-writers';
import { ROUND_ROBIN } from './round-robin';
import { parseProcesses, Policy, randomProcesses, schedule, Schedule } from './scheduler';
import { SCHEDULING_RACE } from './scheduling-race';
import { SEMAPHORE } from './semaphore';
import { cpuUse, THRASHING } from './thrashing';
import { randomTurns } from './turns';
import { VIRTUAL_ADDRESSES } from './virtual-addresses';

/** Variables shown on the last step of a run. */
const end = (s: AlgorithmScenario, values: Record<string, string> = {}) =>
  s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars!;
const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

const procs = (arrivals: string, bursts: string, priorities?: string) =>
  parseProcesses({ arrivals, bursts, ...(priorities ? { priorities } : {}) });

/** `P1 0-5` per run slice. */
const gantt = (s: Schedule) =>
  s.slices.filter((x) => !x.overhead).map((x) => `P${x.pid + 1} ${x.from}-${x.to}`);

describe('CPU scheduling', () => {
  it('first come, first served runs in order of arrival', () => {
    const s = schedule(procs('0, 1, 2, 3', '5, 3, 1, 4'), fcfs());
    expect(gantt(s)).toEqual(['P1 0-5', 'P2 5-8', 'P3 8-9', 'P4 9-13']);
    expect(s.waiting).toEqual([0, 4, 6, 6]);
    expect(FCFS.run(defaultsOf(FCFS)).at(-1)!.vars!['avg waiting']).toBe(4);
  });

  it('shortest job first and shortest remaining time give the textbook averages', () => {
    const p = procs('0, 2, 4, 5', '7, 4, 1, 4');
    const a = schedule(p, sjf());
    expect(gantt(a)).toEqual(['P1 0-7', 'P3 7-8', 'P2 8-12', 'P4 12-16']);
    expect(a.waiting).toEqual([0, 6, 3, 7]);
    const b = schedule(p, srtf());
    expect(gantt(b)).toEqual(['P1 0-2', 'P2 2-4', 'P3 4-5', 'P2 5-7', 'P4 7-11', 'P1 11-16']);
    expect(b.waiting).toEqual([9, 1, 0, 2]);
  });

  it('round robin puts new arrivals before the interrupted process', () => {
    const s = schedule(procs('0, 1, 2, 3', '5, 3, 1, 4'), roundRobin(2));
    expect(gantt(s)).toEqual([
      'P1 0-2',
      'P2 2-4',
      'P3 4-5',
      'P1 5-7',
      'P4 7-9',
      'P2 9-10',
      'P1 10-11',
      'P4 11-13',
    ]);
    expect(s.response).toEqual([0, 1, 2, 4]);
    expect(s.switches).toBe(7);
  });

  it('round robin with a huge slice equals first come, first served', () => {
    const p = procs('0, 1, 2, 3', '5, 3, 1, 4');
    expect(gantt(schedule(p, roundRobin(20)))).toEqual(gantt(schedule(p, fcfs())));
  });

  it('a switch costs time, but not when the same process continues', () => {
    const p = procs('0, 0', '4, 2');
    const s = schedule(p, roundRobin(2, 1));
    expect(gantt(s)).toEqual(['P1 0-2', 'P2 3-5', 'P1 6-8']);
    expect(s.waiting).toEqual([4, 3]);
    const alone = schedule(procs('0', '6'), roundRobin(2, 1));
    expect(gantt(alone)).toEqual(['P1 0-6']);
    expect(alone.switches).toBe(0);
  });

  it('ageing saves a process from starving', () => {
    const p = procs('0, 1, 2, 5, 9, 13', '3, 4, 4, 4, 4, 4', '2, 4, 1, 2, 2, 2');
    const without = schedule(p, byPriority(true, 0));
    const aged = schedule(p, byPriority(true, 3));
    expect(gantt(without).at(-1)).toBe('P2 19-23');
    expect(gantt(aged).filter((x) => x.startsWith('P2'))).toEqual(['P2 7-8', 'P2 12-15']);
    expect(aged.waiting[1]).toBe(10);
    expect(without.waiting[1]).toBe(18);
    expect(aged.frames.some((f) => f.note.startsWith('Ageing: P2'))).toBe(true);
  });

  it('priority without interruption lets the running process finish', () => {
    const s = schedule(procs('0, 1, 2', '5, 2, 2', '3, 2, 1'), byPriority(false, 0));
    expect(gantt(s)).toEqual(['P1 0-5', 'P3 5-7', 'P2 7-9']);
  });

  it('the CPU idles until somebody arrives', () => {
    const s = schedule(procs('2, 9', '3, 1'), fcfs());
    expect(gantt(s)).toEqual(['P1 2-5', 'P2 9-10']);
    expect(s.frames.filter((f) => f.note.includes('idle')).length).toBe(2);
  });

  it('every scheduler runs each process exactly as long as it needs, one at a time', () => {
    const policies: Policy[] = [
      fcfs(),
      sjf(),
      srtf(),
      roundRobin(1),
      roundRobin(3, 2),
      byPriority(true, 0),
      byPriority(true, 2),
      byPriority(false, 4),
    ];
    for (let seed = 1; seed <= 40; seed++) {
      const p = parseProcesses(randomProcesses(seededRandom(seed * 31), true));
      const least = schedule(p, srtf()).waiting.reduce((a, b) => a + b, 0);
      for (const policy of policies) {
        const s = schedule(p, policy);
        p.forEach((proc, pid) => {
          const mine = s.slices.filter((x) => x.pid === pid && !x.overhead);
          expect(mine.reduce((sum, x) => sum + x.to - x.from, 0)).toBe(proc.burst);
          expect(mine[0].from).toBeGreaterThanOrEqual(proc.arrival);
          expect(s.turnaround[pid]).toBe(mine.at(-1)!.to - proc.arrival);
        });
        for (let i = 1; i < s.slices.length; i++)
          expect(s.slices[i].from).toBeGreaterThanOrEqual(s.slices[i - 1].to);
        // shortest remaining time is optimal
        expect(s.waiting.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(least);
      }
    }
  });

  it('bars of one row never overlap and keep unique ids', () => {
    for (const f of ROUND_ROBIN.run({ ...defaultsOf(ROUND_ROBIN), quantum: '1', cost: '1' })) {
      const panel = f.state.panels[0];
      if (panel.kind !== 'spans') throw new Error('timeline expected');
      expect(new Set(panel.spans.map((s) => s.id)).size).toBe(panel.spans.length);
      for (const a of panel.spans)
        for (const b of panel.spans)
          if (a !== b && a.row === b.row) expect(a.to <= b.from || b.to <= a.from).toBe(true);
    }
  });

  it('race: the winner depends on what is compared', () => {
    const base = defaultsOf(SCHEDULING_RACE);
    const even = { ...base, arrivals: '0, 0, 0', bursts: '4, 4, 4', priorities: '1, 1, 1' };
    const winner = (by: string) =>
      SCHEDULING_RACE.run({ ...even, by })
        .at(-1)!
        .state.lanes!.map((l) => l.best);
    expect(winner('waiting')).toEqual([true, false]);
    expect(winner('response')).toEqual([false, true]);
  });

  it('asks for lists of the same length', () => {
    expect(() => procs('0, 1', '3')).toThrow(/2 arrival times but 1 run times/);
    expect(() => procs('0', '0')).toThrow();
    expect(() => procs('0', '3', '1, 2')).toThrow(/priorities/);
  });
});

describe('feedback queue', () => {
  it('moves a long job down and keeps an interactive one at the top', () => {
    const levels = FEEDBACK_QUEUE.run(defaultsOf(FEEDBACK_QUEUE)).map((f) => {
      const p = f.state.panels.find((x) => x.label === 'processes');
      return p?.kind === 'matrix' ? p.rows.map((r) => r[3].value) : [];
    });
    expect(levels.at(-1)).toEqual(['Q3', 'Q1', 'Q2']);
    expect(levels.every((l) => l[1] === 'Q1')).toBe(true);
  });

  it('the boost shortens the wait of a starving job', () => {
    const [plain, boosted] = FEEDBACK_QUEUE.examples!.map((e) =>
      Number(String(end(FEEDBACK_QUEUE, e.values)['waiting']).split(',')[0]),
    );
    expect(boosted).toBeLessThan(plain);
  });

  it('runs every process for exactly its run time, one at a time', () => {
    for (const seed of seeds) {
      const base = defaultsOf(FEEDBACK_QUEUE);
      const values: Record<string, string> = {
        ...base,
        ...FEEDBACK_QUEUE.random(seededRandom(seed), base),
        boost: '7',
      };
      const ran: number[] = [];
      const bars = String(end(FEEDBACK_QUEUE, values)['runs'])
        .split(' · ')
        .map((x) => /P(\d+) (\d+)-(\d+)/.exec(x)!.slice(1).map(Number));
      for (const [p, from, to] of bars) ran[p - 1] = (ran[p - 1] ?? 0) + to - from;
      expect(ran).toEqual(values['bursts'].split(', ').map(Number));
      bars.sort((a, b) => a[1] - b[1]);
      bars.forEach((b, i) => expect(i === 0 || bars[i - 1][2] <= b[1]).toBe(true));
    }
  });
});

describe('fair scheduler', () => {
  it('builds a valid red-black search tree for every size', () => {
    for (let n = 0; n <= 20; n++) {
      const list = Array.from({ length: n }, (_, i) => i);
      const order: number[] = [];
      const black = (x: ReturnType<typeof redBlack>): number => {
        if (!x) return 1;
        const l = black(x.left);
        order.push(x.pid);
        expect(black(x.right)).toBe(l);
        if (x.red) expect(x.left?.red || x.right?.red || false).toBe(false);
        return l + (x.red ? 0 : 1);
      };
      const root = redBlack(list);
      black(root);
      expect(order).toEqual(list);
      expect(root?.red ?? false).toBe(false);
    }
  });

  it('shares the time by weight', () => {
    const v = { arrivals: '0, 0', bursts: '4, 8', weights: '1, 2', period: '6' };
    expect(end(FAIR_SCHEDULER, v)['runs']).toBe('P1 0-2 · P2 2-6 · P1 6-8 · P2 8-12');
  });
});

describe('paging', () => {
  it('gives the textbook fault counts', () => {
    const refs = parseRefs('7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1');
    expect(countFaults(refs, 3, 'fifo')).toBe(15);
    expect(countFaults(refs, 3, 'lru')).toBe(12);
    expect(countFaults(refs, 3, 'optimal')).toBe(9);
  });

  it('the clock spares a page that was used', () => {
    // all bits are 1 when 4 arrives: one full round, page 1 goes; then 2 is used and spared
    const { memory } = runPaging([1, 2, 3, 4, 2, 5], 3, 'clock');
    expect(memory[3]).toEqual([4, 2, 3]);
    expect(memory[5]).toEqual([4, 2, 5]);
  });

  it('optimal is never beaten, and LRU and optimal never get worse with more memory', () => {
    for (const seed of seeds) {
      const list = parseRefs(randomRefs(seededRandom(seed)));
      for (let m = 1; m <= 6; m++) {
        const best = countFaults(list, m, 'optimal');
        for (const p of PAGE_POLICIES)
          expect(countFaults(list, m, p.id)).toBeGreaterThanOrEqual(best);
        expect(countFaults(list, m + 1, 'optimal')).toBeLessThanOrEqual(best);
        expect(countFaults(list, m + 1, 'lru')).toBeLessThanOrEqual(countFaults(list, m, 'lru'));
      }
    }
  });

  it("shows Belady's anomaly with FIFO but not with LRU", () => {
    expect(end(BELADY)).toMatchObject({ small: 9, large: 10, anomaly: true });
    expect(end(BELADY, { policy: 'lru' })).toMatchObject({ small: 10, large: 8, anomaly: false });
  });

  it('the CPU use rises and then collapses', () => {
    expect(end(THRASHING)['use']).toBe('50, 100, 100, 20, 20, 20');
    expect(cpuUse(1, 10, 0)).toBe(100);
    const v = { view: 'window', refs: '1, 1, 2, 3, 1', window: '3' };
    expect(end(THRASHING, v)['peak']).toBe(3);
  });
});

describe('address translation', () => {
  it('translates addresses and counts hits and faults', () => {
    // pages 2, 2, 0, 4, 2, 1 with a TLB of two entries
    expect(end(VIRTUAL_ADDRESSES)).toMatchObject({
      physical: '85, 92, 37, 118, 88, 53',
      hits: 1,
      faults: 1,
      accesses: 11,
    });
  });

  it('creates only the page tables that are needed', () => {
    expect(end(PAGE_TABLES)).toMatchObject({ tables: 3, entries: 24, frame: 5 });
    expect(end(PAGE_TABLES, { levels: '3' })).toMatchObject({ tables: 5, entries: 20, frame: 5 });
    expect(end(PAGE_TABLES, { find: '20' })['frame']).toBe('not mapped');
    expect(end(PAGE_TABLES, PAGE_TABLES.examples![0].values)['entries']).toBe(72);
  });
});

describe('memory allocation', () => {
  it('first, best and worst fit choose different holes', () => {
    const ops = 'A30, B10, C15, D10, E35, -A, -C, F12';
    expect(end(MEMORY_FIT, { ops, fit: 'first' })['layout']).toContain('F@0');
    expect(end(MEMORY_FIT, { ops, fit: 'best' })['layout']).toContain('F@40');
    const v = { ops: 'A15, B10, C30, D45, -A, -C, F12', fit: 'worst' };
    expect(end(MEMORY_FIT, v)['layout']).toContain('F@25');
  });

  it('the examples show what their names promise', () => {
    const [pieces, join, worst] = MEMORY_FIT.examples!;
    expect(end(MEMORY_FIT, pieces.values)).toMatchObject({ failed: 1, free: 40 });
    expect(end(MEMORY_FIT, join.values)['failed']).toBe(0);
    expect(end(MEMORY_FIT, worst.values)['failed']).toBe(0);
    for (const fit of ['first', 'best'])
      expect(end(MEMORY_FIT, { ...worst.values, fit })['failed']).toBe(1);
  });

  it('the buddy allocator splits, wastes and merges', () => {
    expect(end(BUDDY_ALLOCATOR, { ops: 'A7, B14, -A, -B' })['layout']).toBe('free:64');
    expect(end(BUDDY_ALLOCATOR, { ops: 'A14, B30' })).toMatchObject({
      layout: 'A:16 free:16 B:32',
      wasted: 4,
    });
    const apart = BUDDY_ALLOCATOR.examples![2].values;
    expect(end(BUDDY_ALLOCATOR, apart)).toMatchObject({ failed: 1, free: 32 });
  });
});

/** `R1 0-4 · W2 4-6` as intervals. */
const intervals = (text: unknown) =>
  String(text)
    .split(' · ')
    .map((x) => {
      const [, name, from, to] = /(\w+) (\d+)-(\d+)/.exec(x)!;
      return { name, from: Number(from), to: Number(to) };
    });

describe('race condition', () => {
  it('only the two serial orders of twenty keep both updates', () => {
    expect(new Set(ORDERS).size).toBe(20);
    expect(ORDERS.filter((o) => resultOf(o) === 2)).toEqual(['AAABBB', 'BBBAAA']);
  });

  it('the step-by-step run agrees with the table, and a lock always helps', () => {
    for (const turns of ORDERS) {
      expect(end(RACE_CONDITION, { turns })['counter']).toBe(resultOf(turns));
      expect(end(RACE_CONDITION, { turns, mode: 'lock' })['counter']).toBe(2);
    }
  });
});

describe('Peterson', () => {
  it('never lets both in and never gets stuck, in any order', () => {
    for (let mask = 0; mask < 512; mask++) {
      const turns = Array.from({ length: 9 }, (_, i) => ((mask >> i) & 1 ? 'A' : 'B')).join('');
      expect(end(PETERSON, { turns }), turns).toEqual({ broken: false, deadlock: false });
    }
  });

  it('the simpler ideas fail', () => {
    expect(end(PETERSON, PETERSON.examples![0].values)['broken']).toBe(true);
    expect(end(PETERSON, PETERSON.examples![1].values)['deadlock']).toBe(true);
  });
});

describe('semaphore', () => {
  it('serves in order of arrival', () => {
    expect(end(SEMAPHORE)['waits']).toBe('0, 4, 7, 9, 6');
    expect(end(SEMAPHORE, { permits: '2' })['waits']).toBe('0, 0, 3, 2, 0');
  });

  it('never has more threads inside than permits', () => {
    for (const seed of seeds) {
      const v = SEMAPHORE.random(seededRandom(seed), {});
      const list = intervals(end(SEMAPHORE, v)['inside']);
      for (const a of list) {
        const together = list.filter((b) => b.from <= a.from && a.from < b.to).length;
        expect(together).toBeLessThanOrEqual(Number(v['permits']));
      }
    }
  });
});

describe('readers and writers', () => {
  it('a writer is always alone, under every rule', () => {
    for (const rule of ['readers', 'writers', 'fair'])
      for (const seed of seeds) {
        const v = READERS_WRITERS.random(seededRandom(seed), {});
        const list = intervals(end(READERS_WRITERS, { ...v, rule })['inside']);
        expect(list.length).toBe(7);
        for (const w of list.filter((x) => x.name[0] === 'W'))
          expect(list.filter((x) => x.from < w.to && w.from < x.to)).toEqual([w]);
      }
  });

  it('the rule decides who waits', () => {
    const v = { kinds: 'R, W, R', arrivals: '0, 1, 2', stays: '4, 2, 5' };
    expect(end(READERS_WRITERS, { ...v, rule: 'readers' })['waits']).toBe('0, 6, 0');
    expect(end(READERS_WRITERS, { ...v, rule: 'writers' })['waits']).toBe('0, 3, 4');
    expect(end(READERS_WRITERS, { ...v, rule: 'fair' })['waits']).toBe('0, 3, 4');
  });
});

describe('producer and consumer', () => {
  it('keeps the number of items between 0 and the buffer size', () => {
    for (const seed of seeds) {
      const turns = randomTurns(seededRandom(seed), 'PC', 20);
      for (const size of ['1', '3']) {
        const v = end(PRODUCER_CONSUMER, { turns, size });
        const left = Number(v['made']) - Number(v['taken']);
        expect(v['deadlock']).toBe(false);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left).toBeLessThanOrEqual(Number(size));
      }
    }
  });

  it('a sleeping producer goes on when a place is free', () => {
    expect(end(PRODUCER_CONSUMER, { turns: 'PPPPC' })).toMatchObject({ made: 4, taken: 1 });
  });

  it('taking the mutex first ends in a deadlock', () => {
    expect(end(PRODUCER_CONSUMER, PRODUCER_CONSUMER.examples![1].values)['deadlock']).toBe(true);
    expect(end(PRODUCER_CONSUMER, { order: 'wrong', turns: 'CP' })['deadlock']).toBe(true);
  });
});

describe('dining philosophers', () => {
  it('left fork first gets stuck when everybody moves in step', () => {
    for (const n of ['2', '3', '5', '7'])
      expect(end(DINING_PHILOSOPHERS, { n, turns: '1, 2' })['deadlock'], n).toBe(true);
    const lucky = DINING_PHILOSOPHERS.examples![3].values;
    expect(end(DINING_PHILOSOPHERS, lucky)['deadlock']).toBe(false);
  });

  it('the three ways out always work', () => {
    for (const plan of ['order', 'waiter', 'both'])
      for (let n = 2; n <= 7; n++)
        for (const seed of seeds.slice(0, 15)) {
          const v = { n: `${n}`, plan };
          const turns = DINING_PHILOSOPHERS.random(seededRandom(seed), v);
          const r = end(DINING_PHILOSOPHERS, { ...v, ...turns });
          expect(r['deadlock'], `${plan} ${n}`).toBe(false);
          expect(String(r['order']).split(' ').length).toBe(n);
        }
  });
});

describe('banker', () => {
  it('solves the textbook example and its requests', () => {
    expect(end(BANKERS)).toMatchObject({ safe: true, order: 'P1 → P3 → P4 → P0 → P2' });
    const [yes, no, unsafe] = BANKERS.examples!.map((e) => end(BANKERS, e.values));
    expect(yes['granted']).toBe(true);
    expect(no).toMatchObject({ granted: false, safe: false });
    expect(unsafe).toMatchObject({ safe: false, order: 'P1' });
  });

  it('refuses a request that fits but would be unsafe', () => {
    const v = { alloc: '5; 2; 2', max: '10; 4; 9', free: '3' };
    expect(end(BANKERS, v)['safe']).toBe(true);
    expect(end(BANKERS, { ...v, request: '2: 1' })['granted']).toBe(false);
  });

  it('agrees with trying every order', () => {
    const rows = (s: string) => s.split(';').map((r) => r.trim().split(' ').map(Number));
    for (const seed of seeds) {
      const v = BANKERS.random(seededRandom(seed), {});
      const [has, max] = [rows(v['alloc']), rows(v['max'])];
      const can = (work: number[], left: number[]): boolean =>
        !left.length ||
        left.some(
          (p) =>
            work.every((w, i) => max[p][i] - has[p][i] <= w) &&
            can(
              work.map((w, i) => w + has[p][i]),
              left.filter((x) => x !== p),
            ),
        );
      expect(end(BANKERS, v)['safe']).toBe(can(rows(v['free'])[0], [0, 1, 2, 3]));
    }
  });
});

describe('deadlock detection', () => {
  it('finds the circle and nothing else', () => {
    const [queue, two] = DEADLOCK_DETECTION.examples!;
    expect(end(DEADLOCK_DETECTION)).toEqual({ deadlock: true, processes: 'P1 P2 P3' });
    expect(end(DEADLOCK_DETECTION, queue.values)['deadlock']).toBe(false);
    expect(end(DEADLOCK_DETECTION, two.values)['processes']).toBe('P1 P2');
  });

  it('agrees with removing everybody who can finish', () => {
    for (const seed of seeds) {
      const { edges } = DEADLOCK_DETECTION.random(seededRandom(seed), {});
      let left = edges.split(', ').map((e) => e.split('>'));
      for (let size = -1; size !== left.length;) {
        size = left.length;
        left = left.filter(([, to]) => left.some(([from]) => from === to));
      }
      expect(end(DEADLOCK_DETECTION, { edges })['deadlock'], edges).toBe(left.length > 0);
    }
  });
});

describe('disk scheduling', () => {
  const requests = [98, 183, 37, 122, 14, 124, 65, 67];
  const total = (p: DiskPolicy, up = true) => distance(planMoves(requests, 53, 200, up, p));

  it('gives the textbook distances', () => {
    expect(total('fcfs')).toBe(640);
    expect(total('sstf')).toBe(236);
    expect(total('scan', false)).toBe(236);
    expect(total('look', false)).toBe(208);
    expect(total('look')).toBe(299);
    expect(total('cscan')).toBe(146 + 199 + 37);
    expect(total('clook')).toBe(322);
  });

  it('serves every request exactly once, starting where the head is', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const v = DISK_SCHEDULING.random(seededRandom(seed), { size: '50' });
      const list = v['requests'].split(', ').map(Number);
      for (const { id } of DISK_POLICIES)
        for (const up of [true, false]) {
          const moves = planMoves(list, Number(v['head']), 50, up, id);
          const served = moves.filter((m) => m.request >= 0);
          expect(served.map((m) => m.request).sort((a, b) => a - b)).toEqual(list.map((_, i) => i));
          expect(served.every((m) => list[m.request] === m.to)).toBe(true);
          let at = Number(v['head']);
          for (const m of moves) {
            expect(m.from).toBe(at);
            at = m.to;
          }
        }
    }
  });

  it('the example in which nearest first is beaten is true', () => {
    const v = { ...defaultsOf(DISK_SCHEDULING), ...DISK_SCHEDULING.examples![1].values };
    const list = v['requests'].split(', ').map(Number);
    const of = (p: DiskPolicy) =>
      distance(planMoves(list, Number(v['head']), Number(v['size']), true, p));
    expect(of('look')).toBeLessThan(of('sstf'));
  });
});

describe('file allocation', () => {
  it('counts the reads of each method', () => {
    const reads = (method: string) => end(FILE_ALLOCATION, { method, read: 'D6' })['reads'];
    expect(['contiguous', 'linked', 'indexed', 'inode'].map(reads)).toEqual([1, 6, 2, 2]);
    expect(end(FILE_ALLOCATION, { method: 'inode', read: 'D3' })['reads']).toBe(1);
  });

  it('only contiguous files suffer from gaps', () => {
    const v = { ops: 'A8, B8, C8, D8, -A, -C, E10', read: 'D1' };
    expect(end(FILE_ALLOCATION, v)).toMatchObject({ failed: 1, free: 16 });
    expect(end(FILE_ALLOCATION, { ...v, method: 'linked' })['failed']).toBe(0);
  });

  it('never gives a block to two files', () => {
    for (const method of ['contiguous', 'linked', 'indexed', 'inode'])
      for (let seed = 1; seed <= 30; seed++) {
        const v = FILE_ALLOCATION.random(seededRandom(seed), {});
        const blocks = String(end(FILE_ALLOCATION, { ...v, method })['files']).match(/\d+/g) ?? [];
        expect(new Set(blocks).size).toBe(blocks.length);
      }
  });
});

describe('RAID', () => {
  it('rebuilds any disk on every level except 0', () => {
    for (const level of ['0', '1', '4', '5'])
      for (let disks = 3; disks <= 6; disks++)
        for (let fail = 1; fail <= disks; fail++) {
          const v = end(RAID, { level, disks: `${disks}`, fail: `${fail}` });
          expect(v['restored'], `${level} ${disks} ${fail}`).toBe(level !== '0');
        }
  });

  it('moves the parity around on RAID 5 only', () => {
    expect([0, 1, 2, 3, 4].map((r) => parityDisk('5', r, 4))).toEqual([3, 2, 1, 0, 3]);
    expect([0, 1, 2].map((r) => parityDisk('4', r, 4))).toEqual([3, 3, 3]);
  });
});

describe('journaling', () => {
  const orders = ['D, I, B', 'D, B, I', 'I, D, B', 'I, B, D', 'B, D, I', 'B, I, D'];

  it('with a journal every crash leaves a consistent disk: all or nothing', () => {
    for (const order of orders)
      for (let crash = 0; crash <= 8; crash++)
        expect(end(JOURNALING, { mode: 'journal', order, crash: `${crash}` })).toEqual({
          consistent: true,
          updated: crash >= 4,
        });
  });

  it('without a journal some crashes damage the disk', () => {
    const bad = orders.flatMap((order) =>
      [0, 1, 2, 3]
        .filter((c) => !end(JOURNALING, { order, crash: `${c}` })['consistent'])
        .map((c) => `${order}:${c}`),
    );
    // after one write only "data first" is harmless, after two writes nothing is
    expect(bad.length).toBe(4 + 6);
    expect(bad).not.toContain('D, I, B:1');
  });
});
