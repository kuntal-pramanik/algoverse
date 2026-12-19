import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseInts, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Message, clusterPanel, inRow } from './cluster';

/** Writes kept per run, so the log table stays readable. */
const MAX_WRITES = 24;
/** Log columns drawn (the newest ones). */
const SHOWN = 8;

interface Entry {
  /** Unique over the whole run, so two different "v3" can be told apart. */
  readonly id: number;
  readonly version: number;
  readonly value: number;
}

interface Copy {
  readonly id: number;
  readonly to: number;
  readonly entry: Entry;
  readonly sent: number;
  readonly arrive: number;
}

interface Replica {
  log: Entry[];
  up: boolean;
}

export class ReplicationMachine implements Machine {
  readonly nodes: Replica[];
  leader = 0;
  time = 0;
  /** Writes the client was told "ok" for that no replica up has any more. */
  lost: Entry[] = [];
  private copies: Copy[] = [];
  private nextEntry = 1;
  private nextCopy = 1;
  private focus = -1;
  private client: Message[] = [];
  private gone = new Set<number>();
  private fresh = -1;

  constructor(
    readonly sync: boolean,
    /** Copy delay (ticks) to each replica when it is a follower; N1 uses 1. */
    private readonly lags: readonly number[],
  ) {
    this.nodes = lags.map(() => ({ log: [], up: true }));
  }

  /** x as replica `i` sees it. */
  valueAt(i: number): number {
    return this.nodes[i].log.at(-1)?.value ?? 0;
  }

  versionAt(i: number): number {
    return this.nodes[i].log.length;
  }

  view(): Scene {
    const n = this.nodes.length;
    const spots = inRow(n, 0, 170, n > 4 ? 118 : 140);
    const lead = this.nodes[this.leader];
    const cols = Math.max(1, ...this.nodes.map((r) => r.log.length));
    const from = Math.max(1, cols - SHOWN + 1);
    const shownCols = Array.from({ length: cols - from + 1 }, (_, k) => from + k);
    const perTarget = new Map<number, number>();
    const messages: Message[] = [
      ...this.client,
      ...this.copies.map((c) => {
        const k = perTarget.get(c.to) ?? 0;
        perTarget.set(c.to, k + 1);
        const span = Math.max(1, c.arrive - c.sent);
        return {
          id: `c${c.id}`,
          from: name(this.leader),
          to: name(c.to),
          label: `v${c.entry.version}`,
          at: 0.12 + (0.76 * (this.time - c.sent)) / span,
          shift: k * 14,
        };
      }),
    ];
    return {
      chips: [
        { label: 'time', value: this.time },
        { label: 'copying', value: this.sync ? 'synchronous' : 'asynchronous' },
        { label: 'leader', value: name(this.leader) },
        { label: 'leader has', value: `v${lead.log.length} · x=${this.valueAt(this.leader)}` },
      ],
      panels: [
        clusterPanel(
          'client → leader → followers',
          [
            { id: 'client', x: spots[this.leader].x, y: 0, label: 'client', round: true },
            ...this.nodes.map((r, i) => ({
              id: name(i),
              ...spots[i],
              label: name(i),
              width: 92,
              badge: i === this.leader ? 'leader' : r.up ? `lag ${this.lag(i)}` : undefined,
              sub: r.up ? `v${r.log.length} · x=${this.valueAt(i)}` : 'down',
              state: this.stateOf(i),
            })),
          ],
          [
            { from: 'client', to: name(this.leader), directed: true },
            ...this.nodes.map((r, i) => ({
              from: name(this.leader),
              to: name(i),
              directed: true,
              dashed: !r.up,
              state: (!r.up ? 'muted' : undefined) as VisualState | undefined,
            })),
          ],
          messages,
        ),
        matrixPanel(
          `log on each replica (x after each write${from > 1 ? `, last ${SHOWN}` : ''})`,
          this.nodes.map((r) =>
            shownCols.map((v) => (r.log[v - 1] ? r.log[v - 1].value : r.up ? '·' : '')),
          ),
          (row, c) => {
            const e = this.nodes[row].log[shownCols[c] - 1];
            if (!e) return 'muted';
            if (this.gone.has(e.id)) return 'removed';
            if (e.id === this.fresh) return 'new';
            return row === this.leader ? 'visited' : undefined;
          },
          {
            rows: this.nodes.map((r, i) => `${name(i)}${i === this.leader ? ' ★' : ''}`),
            cols: shownCols.map((v) => `v${v}`),
            cellSize: 42,
          },
        ),
      ],
    };
  }

  op(id: string, value: string): Frame<Scene>[] {
    switch (id) {
      case 'write':
        return this.write(parseOneInt(value, 'the value to write', -999, 999));
      case 'read':
        return this.read(this.parseNode(value));
      case 'tick':
        return this.tick();
      case 'crash':
        return this.crash();
      case 'restart':
        return this.restart();
    }
    throw new InputError(`There is no operation called "${id}".`);
  }

  private lag(i: number): number {
    return this.lags[i];
  }

  private stateOf(i: number): VisualState | undefined {
    const r = this.nodes[i];
    if (!r.up) return 'removed';
    if (i === this.focus) return 'frontier';
    if (i === this.leader) return 'pivot';
    return r.log.length < this.nodes[this.leader].log.length ? 'swap' : 'found';
  }

  private parseNode(text: string): number {
    const t = text.trim();
    const m = /^n?(\d)$/i.exec(t);
    if (!m) throw new InputError('Name the replica to read from, e.g. N2 (or just 2).');
    const i = Number(m[1]) - 1;
    if (i < 0 || i >= this.nodes.length)
      throw new InputError(
        `There is no replica ${t.toUpperCase()}; use N1 to N${this.nodes.length}.`,
      );
    if (!this.nodes[i].up) throw new InputError(`${name(i)} is down, so it cannot answer a read.`);
    return i;
  }

  private tracer(): SceneTracer {
    this.focus = -1;
    this.client = [];
    this.gone = new Set();
    this.fresh = -1;
    return new SceneTracer(() => this.view());
  }

  /** Sends `entry` to follower `i`; it arrives after that follower's lag. */
  private send(i: number, entry: Entry): void {
    this.copies.push({
      id: this.nextCopy++,
      to: i,
      entry,
      sent: this.time,
      arrive: this.time + this.lag(i),
    });
  }

  private followers(): number[] {
    return this.nodes.map((_, i) => i).filter((i) => i !== this.leader && this.nodes[i].up);
  }

  /** Moves the clock on by one tick and applies the copies that arrive. */
  private advance(): Copy[] {
    this.time += 1;
    const arrived = this.copies.filter((c) => c.arrive <= this.time);
    this.copies = this.copies.filter((c) => c.arrive > this.time);
    for (const c of arrived) {
      const r = this.nodes[c.to];
      // copies of one follower arrive in order; anything else is already there or out of date
      if (r.up && r.log.length === c.entry.version - 1) r.log.push(c.entry);
    }
    return arrived;
  }

  private write(value: number): Frame<Scene>[] {
    if (this.nextEntry > MAX_WRITES)
      throw new InputError(`Please use at most ${MAX_WRITES} writes; reset to start again.`);
    const t = this.tracer();
    const lead = this.nodes[this.leader];
    const entry: Entry = { id: this.nextEntry++, version: lead.log.length + 1, value };
    const L = name(this.leader);
    this.client = [{ id: 'w', from: 'client', to: L, label: `x=${value}`, at: 0.6 }];
    t.snap(
      `The client writes x = ${value}. Every write goes to the leader, ${L}: only one replica decides the order of writes, so all copies end up the same.`,
      0,
      { time: this.time, value },
    );
    lead.log.push(entry);
    this.fresh = entry.id;
    const fol = this.followers();
    fol.forEach((i) => this.send(i, entry));
    this.client = [];
    if (!this.sync) {
      this.client = [{ id: 'w', from: 'client', to: L, label: 'ok', at: 0.25 }];
      t.snap(
        `${L} appends v${entry.version} (x = ${value}) and answers "ok" at once. ${
          fol.length
            ? `Copies leave for ${fol.map((i) => `${name(i)} (arrives at time ${this.time + this.lag(i)})`).join(', ')}. Until then those followers still show the old value.`
            : 'There is no follower up, so this write exists on one machine only.'
        }`,
        1,
        { time: this.time, version: entry.version, 'copies sent': fol.length },
      );
      this.client = [];
      return t.finish(
        `Asynchronous: the client waited 0 ticks. The leader has v${entry.version}. ${this.behindText()}`,
        1,
        { version: entry.version, waited: 0 },
      );
    }
    const wait = Math.max(0, ...fol.map((i) => this.lag(i)));
    t.snap(
      `${L} appends v${entry.version} (x = ${value}) and sends copies to ${fol.map(name).join(', ') || 'nobody'}. Synchronous: the client hears nothing until every follower that is up has stored it – ${plural(wait, 'tick')}.`,
      2,
      { time: this.time, version: entry.version, 'wait for': fol.length },
    );
    const start = this.time;
    while (this.copies.some((c) => c.entry.id === entry.id)) {
      const got = this.advance().filter((c) => c.entry.id === entry.id);
      t.snap(
        `Time ${this.time}: ${got.length ? `${got.map((c) => name(c.to)).join(', ')} stored v${entry.version} and acknowledged.` : 'the copies are still on their way.'} ${
          this.copies.some((c) => c.entry.id === entry.id)
            ? 'The client keeps waiting.'
            : 'Every follower has it now.'
        }`,
        2,
        { time: this.time, waited: this.time - start },
      );
    }
    this.client = [{ id: 'w', from: 'client', to: L, label: 'ok', at: 0.25 }];
    t.snap(
      `Now ${L} answers "ok". The write is on ${plural(fol.length + 1, 'replica')}, so losing the leader cannot lose it.`,
      2,
      { time: this.time, waited: this.time - start },
    );
    this.client = [];
    return t.finish(
      `Synchronous: the client waited ${plural(this.time - start, 'tick')} – as long as the slowest follower. In exchange every replica that is up has v${entry.version}.`,
      2,
      { version: entry.version, waited: this.time - start },
    );
  }

  private read(i: number): Frame<Scene>[] {
    const t = this.tracer();
    this.focus = i;
    const N = name(i);
    const have = this.versionAt(i);
    const top = this.versionAt(this.leader);
    t.snap(
      `The client reads x from ${N}${i === this.leader ? ', the leader' : ', a follower – spreading reads over followers is the main reason to have them'}.`,
      0,
      { from: N, time: this.time },
    );
    const x = this.valueAt(i);
    const stale = have < top;
    const coming = this.copies
      .filter((c) => c.to === i)
      .map((c) => `v${c.entry.version} at time ${c.arrive}`);
    t.snap(
      `${N} answers x = ${x} (it has applied up to v${have}). ${
        stale
          ? `Stale! The leader is at v${top} with x = ${this.valueAt(this.leader)}. ${coming.length ? `The newer copies are still on their way (${coming.join(', ')}).` : `${N} is missing ${plural(top - have, 'write')}.`} This is replication lag.`
          : 'That is the latest value, the same as on the leader.'
      }`,
      stale ? 2 : 1,
      { read: x, 'replica version': have, 'leader version': top, stale: stale ? 'yes' : 'no' },
    );
    this.focus = -1;
    return t.finish(
      stale
        ? `The read returned x = ${x}, ${top - have} ${top - have === 1 ? 'version' : 'versions'} behind the leader. Reading from the leader, or waiting for the copies, gives x = ${this.valueAt(this.leader)}.`
        : `The read returned the latest value, x = ${x}.`,
      stale ? 2 : 1,
      { read: x, stale: stale ? 'yes' : 'no' },
    );
  }

  private tick(): Frame<Scene>[] {
    const t = this.tracer();
    const before = this.copies.length;
    t.snap(
      `Time passes: ${this.time} → ${this.time + 1}. ${before ? `${plural(before, 'copy', 'copies')} ${before === 1 ? 'is' : 'are'} on the way.` : 'Nothing is on the way.'}`,
      0,
      { time: this.time, 'on the way': before },
    );
    const arrived = this.advance();
    for (const c of arrived) this.fresh = c.entry.id;
    return t.finish(
      arrived.length
        ? `Time ${this.time}: ${arrived.map((c) => `${name(c.to)} applies v${c.entry.version} (x = ${c.entry.value})`).join(', ')}. ${this.behindText()}`
        : `Time ${this.time}: no copy arrives yet. ${this.behindText()}`,
      1,
      { time: this.time, arrived: arrived.length, 'on the way': this.copies.length },
    );
  }

  private crash(): Frame<Scene>[] {
    const old = this.leader;
    const fol = this.followers();
    if (!fol.length)
      throw new InputError(
        `${name(old)} is the only replica up; nobody could take over. Restart the others first.`,
      );
    const t = this.tracer();
    const dropped = this.copies.length;
    this.nodes[old].up = false;
    this.copies = [];
    t.snap(
      `${name(old)}, the leader, crashes!${dropped ? ` ${plural(dropped, 'copy', 'copies')} it had not delivered yet ${dropped === 1 ? 'is' : 'are'} lost with it.` : ''} The followers notice that its heartbeats have stopped.`,
      0,
      { 'copies lost': dropped },
    );
    let best = fol[0];
    for (const i of fol) if (this.versionAt(i) > this.versionAt(best)) best = i;
    this.focus = best;
    t.snap(
      `Failover: pick the follower with the longest log, so as few writes as possible are lost. ${fol.map((i) => `${name(i)} has v${this.versionAt(i)}`).join(', ')} → ${name(best)}.`,
      1,
      Object.fromEntries(fol.map((i) => [name(i), `v${this.versionAt(i)}`])),
    );
    const missing = this.nodes[old].log.slice(this.versionAt(best));
    missing.forEach((e) => this.gone.add(e.id));
    this.leader = best;
    this.focus = -1;
    this.lost = [...this.lost, ...missing];
    t.snap(
      `${name(best)} is the new leader. ${
        missing.length
          ? `${name(old)} had ${plural(missing.length, 'write')} that never reached ${name(best)} (${missing.map((e) => `v${e.version}: x = ${e.value}`).join(', ')}). The client was told "ok" for ${missing.length === 1 ? 'it' : 'them'}, yet ${missing.length === 1 ? 'it is' : 'they are'} lost – the price of asynchronous copying.`
          : `It has every write the old leader had${this.sync ? ' – synchronous copying made sure of that' : ''}, so nothing is lost.`
      }`,
      2,
      { leader: name(best), 'writes lost': missing.length },
    );
    const others = this.followers();
    const sent: string[] = [];
    for (const i of others) {
      const gap = this.nodes[best].log.slice(this.versionAt(i));
      gap.forEach((e) => this.send(i, e));
      if (gap.length) sent.push(`${name(i)} ${plural(gap.length, 'write')}`);
    }
    return t.finish(
      `${name(best)} now takes the writes${sent.length ? ` and sends the followers what they miss (${sent.join(', ')})` : ''}. ${name(old)} stays down until it is restarted.${this.lost.length ? ` Writes lost so far: ${this.lost.length}.` : ''}`,
      3,
      { leader: name(best), 'writes lost': this.lost.length },
    );
  }

  private restart(): Frame<Scene>[] {
    const back = this.nodes.map((_, i) => i).filter((i) => !this.nodes[i].up);
    if (!back.length) throw new InputError('Every replica is already up; crash the leader first.');
    const t = this.tracer();
    const lead = this.nodes[this.leader].log;
    for (const i of back) this.nodes[i].up = true;
    const thrown: string[] = [];
    for (const i of back) {
      const log = this.nodes[i].log;
      let keep = 0;
      while (keep < log.length && keep < lead.length && log[keep].id === lead[keep].id) keep++;
      log.slice(keep).forEach((e) => this.gone.add(e.id));
      if (log.length > keep)
        thrown.push(
          `${name(i)} drops ${log
            .slice(keep)
            .map((e) => `v${e.version} (x = ${e.value})`)
            .join(', ')}`,
        );
    }
    t.snap(
      `${back.map(name).join(', ')} ${back.length === 1 ? 'comes' : 'come'} back as ${back.length === 1 ? 'a follower' : 'followers'} of ${name(this.leader)}. ${
        thrown.length
          ? `${back.length === 1 ? 'Its log' : 'Each log'} must match the leader's: ${thrown.join('; ')} – writes the leader never had, so they are thrown away.`
          : `${back.length === 1 ? 'Its log is' : 'Their logs are'} a prefix of the leader's, so nothing has to be thrown away.`
      }`,
      1,
      { back: back.length, 'thrown away': thrown.length },
    );
    const sent: string[] = [];
    for (const i of back) {
      const log = this.nodes[i].log;
      let keep = 0;
      while (keep < log.length && keep < lead.length && log[keep].id === lead[keep].id) keep++;
      this.nodes[i].log = log.slice(0, keep);
      const gap = lead.slice(keep);
      gap.forEach((e) => this.send(i, e));
      if (gap.length) sent.push(`${name(i)} gets ${plural(gap.length, 'write')}`);
    }
    return t.finish(
      `The followers catch up from ${name(this.leader)}: ${sent.join(', ') || 'nothing is missing'}. Use "Time passes" to let the copies arrive.`,
      2,
      { leader: name(this.leader), catching: sent.length },
    );
  }

  private behindText(): string {
    const top = this.versionAt(this.leader);
    const behind = this.followers().filter((i) => this.versionAt(i) < top);
    return behind.length
      ? `Behind the leader: ${behind.map((i) => `${name(i)} (v${this.versionAt(i)})`).join(', ')}.`
      : 'Every follower that is up has caught up.';
  }
}

const name = (i: number): string => `N${i + 1}`;

export const REPLICATION: StructureScenario = {
  kind: 'structure',
  topicId: 'replication',
  legend: [
    { state: 'pivot', label: 'Leader' },
    { state: 'found', label: 'Follower up to date' },
    { state: 'swap', label: 'Follower behind (lag)' },
    { state: 'frontier', label: 'Replica being read / chosen' },
    { state: 'new', label: 'Write just applied' },
    { state: 'removed', label: 'Down / write lost' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Copying',
      kind: 'choice',
      default: 'async',
      options: [
        { id: 'async', label: 'Asynchronous' },
        { id: 'sync', label: 'Synchronous' },
      ],
    },
    { id: 'lags', label: 'Copy delay of N2, N3… (ticks)', kind: 'text', default: '1, 3' },
  ],
  help: 'One leader (N1 at the start) takes every write and copies it to the followers; each follower gets its copies after its own delay. If N1 later becomes a follower, its delay is 1 tick. Press "Time passes" to move the clock.',
  ops: [
    { id: 'write', label: 'Write x', needsValue: true },
    { id: 'read', label: 'Read from', needsValue: true },
    { id: 'tick', label: 'Time passes' },
    { id: 'crash', label: 'Crash leader' },
    { id: 'restart', label: 'Restart' },
  ],
  valueLabel: 'Value to write, or replica to read from',
  valuePlaceholder: '42  or  N3',
  code: {
    write: [
      'the client sends the write to the leader; it appends it to its log',
      'asynchronous: answer "ok" now; copies follow after each delay',
      'synchronous: send copies, wait for every follower, then answer "ok"',
    ],
    read: [
      'ask the chosen replica for x',
      'it answers with the newest version it has applied',
      'older than the leader → a stale read (replication lag)',
    ],
    tick: ['time ← time + 1', 'copies whose delay has passed arrive and are applied in order'],
    crash: [
      'the leader stops; copies it had not delivered are lost',
      'pick the follower that is up and has the longest log',
      'it becomes the leader; writes it never got are lost',
      'it sends the other followers what they miss',
    ],
    restart: [
      'a replica that was down comes back as a follower',
      "drop log entries the leader doesn't have",
      'copy the missing entries from the leader',
    ],
  },
  initial: [
    ['write', '5'],
    ['tick', ''],
    ['write', '8'],
    ['read', 'N3'],
  ],
  randomValue: (rand) => String(randomInt(rand, 1, 99)),
  create: (v) => {
    const lags = parseInts(v['lags'], {
      what: 'copy delays (one per follower)',
      maxCount: 4,
      lo: 1,
      hi: 5,
    });
    return new ReplicationMachine(v['mode'] === 'sync', [1, ...lags]);
  },
};
