import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { CellsPanel, Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Box, Link, clusterPanel, inColumn } from './cluster';

/** Records one partition can hold in this demo. */
const MAX_RECORDS = 12;
const MAX_GROUPS = 3;
const MAX_CONSUMERS = 5;

interface LogRecord {
  readonly key: string;
  readonly value: string;
}

interface Group {
  readonly name: string;
  /** Consumer numbers, in the order they joined. */
  consumers: number[];
  next: number;
  /** Next offset to read, per partition. */
  offsets: number[];
}

/** hash(key) = the sum of its character codes – simple to follow by hand. */
export const keyHash = (key: string): number =>
  [...key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

const groupName = (text: string): string => {
  const name = text.trim().toLowerCase();
  if (!name) throw new InputError('Type a group name first, e.g. billing.');
  if (!/^[a-z][a-z0-9]{0,7}$/.test(name))
    throw new InputError(
      `"${text.trim()}" is not a group name: use up to 8 letters or digits, starting with a letter.`,
    );
  return name;
};

export class PartitionedLogMachine implements Machine {
  readonly partitions: LogRecord[][];
  private readonly groups: Group[] = [];
  private marks: Record<string, VisualState> = {};
  private boxMarks: Record<string, VisualState> = {};
  private current = '';

  constructor(readonly count: number) {
    this.partitions = Array.from({ length: count }, () => []);
  }

  partitionOf(key: string): number {
    return keyHash(key) % this.count;
  }

  /** Partitions per consumer of a group (consumer p mod c reads partition p). */
  assignment(name: string): number[][] {
    const g = this.find(name);
    if (!g) return [];
    return g.consumers.map((_, i) =>
      this.partitions.map((_, p) => p).filter((p) => p % g.consumers.length === i),
    );
  }

  offsets(name: string): readonly number[] {
    return this.find(name)?.offsets ?? [];
  }

  private find(name: string): Group | undefined {
    return this.groups.find((g) => g.name === name);
  }

  private lag(g: Group): number {
    return this.partitions.reduce((sum, part, p) => sum + part.length - g.offsets[p], 0);
  }

  view(): Scene {
    const cid = (g: Group, c: number) => `${g.name}-${c}`;
    const parts = inColumn(this.count, 0, 0, 70);
    const boxes: Box[] = this.partitions.map((part, p) => ({
      id: `P${p}`,
      ...parts[p],
      label: `P${p}`,
      sub: plural(part.length, 'record'),
      width: 64,
      state: this.boxMarks[`P${p}`],
    }));
    const links: Link[] = [];
    this.groups.forEach((g, gi) => {
      const spots = inColumn(g.consumers.length, 230 + gi * 150, 0, 64);
      const owned = this.assignment(g.name);
      g.consumers.forEach((c, i) => {
        const id = cid(g, c);
        boxes.push({
          id,
          ...spots[i],
          label: id,
          width: 96,
          sub: owned[i].length ? owned[i].map((p) => `P${p}`).join(', ') : 'idle',
          state: this.boxMarks[id] ?? (owned[i].length ? undefined : 'muted'),
        });
        for (const p of owned[i])
          links.push({
            from: `P${p}`,
            to: id,
            directed: true,
            state: this.boxMarks[id] === 'active' ? 'active' : undefined,
          });
      });
    });
    const partition = (part: readonly LogRecord[], p: number): CellsPanel => ({
      kind: 'cells',
      label: `partition ${p}`,
      size: 52,
      cells: [
        ...part.map((r, o) => ({
          id: o,
          value: `${r.key}:${r.value}`,
          caption: `${o}`,
          state: this.marks[`${p}:${o}`] ?? ('default' as const),
        })),
        { id: 'end', value: '', caption: 'next', empty: true },
      ],
      pointers: this.groups.map((g) => ({
        index: g.offsets[p],
        label: g.name,
        tone: g.name === this.current ? ('active' as const) : ('frontier' as const),
      })),
    });
    return {
      chips: [
        { label: 'partitions', value: this.count },
        { label: 'records', value: this.partitions.reduce((s, part) => s + part.length, 0) },
        ...this.groups.map((g) => ({ label: `${g.name} lag`, value: this.lag(g) })),
      ],
      panels: [
        clusterPanel('partitions → consumer groups', boxes, links),
        ...this.partitions.map(partition),
      ],
    };
  }

  op(id: string, value: string): Frame<Scene>[] {
    this.marks = {};
    this.boxMarks = {};
    this.current = '';
    const t = new SceneTracer(() => this.view());
    if (id === 'produce') return this.produce(t, value);
    const [nameText, offsetText] = value.split(/[\s:=]+/).filter(Boolean);
    const name = groupName(nameText ?? '');
    if (id === 'join') return this.join(t, name);
    const g = this.find(name);
    if (!g)
      throw new InputError(
        `There is no group "${name}" yet. Add a consumer to it with "Join group" first.`,
      );
    this.current = name;
    if (id === 'leave') return this.leave(t, g);
    if (id === 'poll') return this.poll(t, g);
    return this.rewind(t, g, offsetText);
  }

  private produce(t: SceneTracer, text: string): Frame<Scene>[] {
    const pairs = text.split(/[\s,;]+/).filter(Boolean);
    if (!pairs.length) throw new InputError('Write key:value pairs, e.g. ann:1, bob:2.');
    if (pairs.length > 8) throw new InputError('Please send at most 8 records at once.');
    const records = pairs.map((pair): LogRecord => {
      const m = /^([a-z]{1,5})[:=]([a-z0-9]{1,4})$/i.exec(pair);
      if (!m) throw new InputError(`"${pair}": write key:value, e.g. ann:1 (key up to 5 letters).`);
      return { key: m[1].toLowerCase(), value: m[2].toLowerCase() };
    });
    const sizes = this.partitions.map((part) => part.length);
    for (const r of records) {
      const p = this.partitionOf(r.key);
      if (++sizes[p] > MAX_RECORDS)
        throw new InputError(
          `Partition ${p} would hold more than ${MAX_RECORDS} records – that is the limit of this demo.`,
        );
    }
    t.snap(
      `Produce ${plural(records.length, 'record')}. The partition is picked from the key alone: hash(key) mod ${this.count}. Records with the same key always land in the same partition, so their order is kept.`,
      0,
      { records: records.length, partitions: this.count },
    );
    for (const r of records) {
      const h = keyHash(r.key);
      const p = h % this.count;
      const part = this.partitions[p];
      part.push(r);
      this.marks = { [`${p}:${part.length - 1}`]: 'new' };
      this.boxMarks = { [`P${p}`]: 'active' };
      const before = part.filter((x) => x.key === r.key).length - 1;
      t.snap(
        `hash("${r.key}") = ${[...r.key].map((c) => c.charCodeAt(0)).join(' + ')} = ${h}, and ${h} mod ${this.count} = ${p}. ${r.key}:${r.value} is appended to partition ${p} at offset ${part.length - 1}${before ? ` – after the ${plural(before, 'older record')} of ${r.key}, so a reader sees them in order` : ''}.`,
        1,
        { key: r.key, hash: h, partition: p, offset: part.length - 1 },
      );
    }
    this.marks = {};
    this.boxMarks = {};
    return t.finish(
      `Done. Records are only ever appended; reading does not remove them. The order is guaranteed inside a partition, not across partitions.`,
      2,
      { records: this.partitions.reduce((s, part) => s + part.length, 0) },
    );
  }

  private join(t: SceneTracer, name: string): Frame<Scene>[] {
    let g = this.find(name);
    if (!g && this.groups.length >= MAX_GROUPS)
      throw new InputError(`This demo has room for ${MAX_GROUPS} groups.`);
    if (g && g.consumers.length >= MAX_CONSUMERS)
      throw new InputError(`A group has at most ${MAX_CONSUMERS} consumers here.`);
    const fresh = !g;
    if (!g) {
      g = { name, consumers: [], next: 1, offsets: this.partitions.map(() => 0) };
      this.groups.push(g);
    }
    const c = g.next++;
    g.consumers.push(c);
    this.current = name;
    t.snap(
      fresh
        ? `A new group "${name}" starts with consumer ${name}-${c}. The group keeps its own offsets – one per partition, all 0 – so it reads the whole log from the start, whatever other groups have read.`
        : `Consumer ${name}-${c} joins group "${name}". The partitions must be shared again (a rebalance) – the group's offsets stay where they are.`,
      0,
      { group: name, consumers: g.consumers.length },
    );
    return this.rebalance(t, g);
  }

  private leave(t: SceneTracer, g: Group): Frame<Scene>[] {
    if (!g.consumers.length)
      throw new InputError(`Group "${g.name}" has no consumers left to remove.`);
    const had = this.assignment(g.name).at(-1)!.length;
    const c = g.consumers.pop()!;
    t.snap(
      `Consumer ${g.name}-${c} leaves group "${g.name}". ${had ? "Its partitions are handed to the other consumers; they continue at the group's offsets, so nothing is skipped." : 'It had no partition, so no reading is interrupted.'}`,
      0,
      { group: g.name, consumers: g.consumers.length },
    );
    if (!g.consumers.length) {
      return t.finish(
        `Group "${g.name}" has no consumers now. Its offsets are kept, so a consumer that joins later continues where the group stopped.`,
        1,
        { group: g.name, lag: this.lag(g) },
      );
    }
    return this.rebalance(t, g);
  }

  private rebalance(t: SceneTracer, g: Group): Frame<Scene>[] {
    const owned = this.assignment(g.name);
    const idle = g.consumers.filter((_, i) => !owned[i].length);
    this.boxMarks = Object.fromEntries(
      g.consumers.map((c, i) => [`${g.name}-${c}`, owned[i].length ? 'found' : 'muted']),
    );
    return t.finish(
      `Rebalance: partition p goes to the consumer in place p mod ${g.consumers.length} of the group (counting from 0) – ${g.consumers.map((c, i) => `${g.name}-${c} reads ${owned[i].length ? owned[i].map((p) => `P${p}`).join(', ') : 'nothing'}`).join('; ')}. Each partition has exactly one reader in the group, which keeps its order.${idle.length ? ` ${this.count} partitions but ${g.consumers.length} consumers: ${idle.map((c) => `${g.name}-${c}`).join(', ')} ${idle.length === 1 ? 'stays' : 'stay'} idle – more consumers than partitions do not help.` : ''}`,
      idle.length ? 2 : 1,
      { group: g.name, consumers: g.consumers.length, idle: idle.length },
    );
  }

  private poll(t: SceneTracer, g: Group): Frame<Scene>[] {
    const owned = this.assignment(g.name);
    t.snap(
      `Poll group "${g.name}": every consumer reads the next record of each of its partitions, at the group's offset, and then commits offset + 1.`,
      0,
      { group: g.name, lag: this.lag(g) },
    );
    let read = 0;
    g.consumers.forEach((c, i) => {
      const id = `${g.name}-${c}`;
      for (const p of owned[i]) {
        const o = g.offsets[p];
        const part = this.partitions[p];
        this.boxMarks = { [id]: 'active', [`P${p}`]: 'active' };
        if (o >= part.length) {
          this.marks = {};
          t.snap(
            `${id}: partition ${p} has nothing new (offset ${o} = its end). The consumer waits for more records.`,
            3,
            { consumer: id, partition: p, offset: o },
          );
          continue;
        }
        const r = part[o];
        g.offsets[p] = o + 1;
        read++;
        this.marks = { [`${p}:${o}`]: 'found' };
        t.snap(
          `${id} reads ${r.key}:${r.value} from partition ${p} at offset ${o} and commits offset ${o + 1}. The record stays in the log for every other group.`,
          2,
          { consumer: id, partition: p, offset: `${o} → ${o + 1}` },
        );
      }
    });
    this.marks = {};
    this.boxMarks = {};
    const idle = g.consumers.filter((_, i) => !owned[i].length).map((c) => `${g.name}-${c}`);
    return t.finish(
      `"${g.name}" read ${plural(read, 'record')}; ${plural(this.lag(g), 'record')} still unread (its lag).${idle.length ? ` ${idle.join(', ')} had no partition, so ${idle.length === 1 ? 'it' : 'they'} read nothing.` : ''}`,
      read ? 2 : 3,
      { group: g.name, read, lag: this.lag(g) },
    );
  }

  private rewind(t: SceneTracer, g: Group, offsetText: string | undefined): Frame<Scene>[] {
    const to = offsetText === undefined ? 0 : parseOneInt(offsetText, 'the offset', 0, MAX_RECORDS);
    const before = this.lag(g);
    g.offsets = this.partitions.map((part) => Math.min(to, part.length));
    this.marks = Object.fromEntries(
      this.partitions.flatMap((part, p) =>
        part.map((_, o): [string, VisualState] => [`${p}:${o}`, o >= to ? 'frontier' : 'muted']),
      ),
    );
    return t.finish(
      `Group "${g.name}" sets its offsets to ${to} in every partition (or to the end, if a partition is shorter). ${this.lag(g) > before ? 'The records are still in the log, so the next polls read them again – handy to replay events after fixing a bug.' : this.lag(g) < before ? 'This skips records the group has not read yet.' : 'Nothing changes for this group.'} Unread records: ${before} → ${this.lag(g)}. Other groups are not affected.`,
      0,
      { group: g.name, offset: to, lag: this.lag(g) },
    );
  }
}

export const PARTITIONED_LOG: StructureScenario = {
  kind: 'structure',
  topicId: 'partitioned-log',
  legend: [
    { state: 'new', label: 'Just appended' },
    { state: 'active', label: 'Partition / consumer at work' },
    { state: 'found', label: 'Read by the group / assigned' },
    { state: 'frontier', label: 'To be read again after a rewind' },
    { state: 'muted', label: 'Idle consumer / already read' },
  ],
  fields: [{ id: 'partitions', label: 'Partitions', kind: 'number', default: '3', min: 1, max: 4 }],
  ops: [
    { id: 'produce', label: 'Produce', needsValue: true },
    { id: 'join', label: 'Join group', needsValue: true },
    { id: 'poll', label: 'Poll group', needsValue: true },
    { id: 'leave', label: 'Leave group', needsValue: true },
    { id: 'rewind', label: 'Rewind group', needsValue: true },
  ],
  valueLabel: 'key:value pairs, a group, or group:offset',
  valuePlaceholder: 'ann:1, bob:2  or  billing  or  billing:0',
  help: 'Produce takes key:value pairs. Join, Poll and Leave take a group name; Rewind takes group:offset (e.g. audit:0). Add more consumers to a group than there are partitions and watch one stay idle.',
  code: {
    produce: [
      'produce(key, value):',
      '  p ← hash(key) mod P   ▸ the same key always goes to the same partition',
      '  append (key, value) to partition p   ▸ its position is its offset',
    ],
    join: [
      'join(group): add a consumer (a new group starts at offset 0)',
      '  rebalance: partition p → the consumer in place (p mod consumers)',
      '  more consumers than partitions: the extra ones stay idle',
    ],
    poll: [
      'poll(group): for each consumer, for each of its partitions p:',
      '  o ← offset[group][p]',
      '  read record o; offset[group][p] ← o + 1   ▸ commit',
      '  o = end of p: nothing new, wait',
    ],
    leave: [
      'leave(group): remove its newest consumer',
      '  rebalance: partition p → the consumer in place (p mod consumers)',
      '  more consumers than partitions: the extra ones stay idle',
    ],
    rewind: [
      'rewind(group, n): offset[group][p] ← n for every partition p',
      '  the next polls read those records again',
    ],
  },
  initial: [
    ['produce', 'ann:1, bob:2, cat:3, ann:4, dan:5, bob:6'],
    ['join', 'billing'],
    ['join', 'billing'],
    ['poll', 'billing'],
    ['join', 'audit'],
    ['poll', 'audit'],
  ],
  randomValue: (rand) =>
    `${['ann', 'bob', 'cat', 'dan', 'eve', 'fay'][randomInt(rand, 0, 5)]}:${randomInt(rand, 1, 99)}`,
  create: (v) => new PartitionedLogMachine(parseOneInt(v['partitions'], 'the partitions', 1, 4)),
};
