import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { MatrixPanel, Scene, SceneTracer, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, onCircle } from './cluster';

/** A leader sends AppendEntries at least this often (ms). */
const HEARTBEAT = 50;
/** Election timeouts are drawn from [TIMEOUT_MIN, TIMEOUT_MAX] ms. */
const TIMEOUT_MIN = 150;
const TIMEOUT_MAX = 300;
/** One-way network delay is drawn from [LATENCY_MIN, LATENCY_MAX] ms. */
const LATENCY_MIN = 8;
const LATENCY_MAX = 20;
/** Longest log of the demo. */
const MAX_LOG = 10;
/** "Time passes" stops after this much simulated time, even when nothing settled. */
const HORIZON = 1500;
/** Guard against runaway simulations. */
const MAX_EVENTS = 900;

export interface RaftEntry {
  readonly term: number;
  readonly cmd: string;
}

type Role = 'follower' | 'candidate' | 'leader';

interface Server {
  readonly name: string;
  up: boolean;
  cut: boolean;
  role: Role;
  term: number;
  votedFor: string | null;
  log: RaftEntry[];
  commit: number;
  /** Length of the election timeout drawn last, and when it runs out. */
  wait: number;
  deadline: number;
  /** Next heartbeat (leaders only). */
  beat: number;
  votes: Set<string>;
  leader: string;
  next: Map<string, number>;
  match: Map<string, number>;
}

type Body =
  | { kind: 'rv'; term: number; lastIndex: number; lastTerm: number }
  | { kind: 'vote'; term: number; granted: boolean }
  | {
      kind: 'ae';
      term: number;
      prevIndex: number;
      prevTerm: number;
      entries: readonly RaftEntry[];
      commit: number;
    }
  | { kind: 'ack'; term: number; success: boolean; prevIndex: number; match: number }
  | { kind: 'ok'; index: number; cmd: string };

interface Flight {
  readonly id: number;
  readonly from: string;
  readonly to: string;
  readonly sent: number;
  readonly arrive: number;
  readonly lost: boolean;
  readonly body: Body;
}

export interface RaftServerView {
  readonly name: string;
  readonly up: boolean;
  readonly cut: boolean;
  readonly role: Role;
  readonly term: number;
  readonly commit: number;
  readonly log: readonly RaftEntry[];
}

const SIM = [
  'client: send the command to the leader',
  '  leader: append it to its own log (not committed yet)',
  'leader: every 50 ms (and at once for new entries) send AppendEntries',
  '  follower: entry before the new ones matches? append, ok – else no',
  '  leader: "no" → nextIndex − 1, try again; "ok" → matchIndex',
  '  an entry of this term on a majority: commit it, answer the client',
  'follower: no leader for a whole timeout → term + 1, ask for votes',
  '  vote yes once per term, only for a log at least as up to date',
  '  votes from a majority: become the leader',
  'any message with a higher term: adopt it, become a follower',
];

const range = (from: number, to: number): string =>
  from === to ? `entry ${from}` : `entries ${from}–${to}`;

export class RaftMachine implements Machine {
  private readonly rand: () => number;
  private readonly servers: Server[];
  private flights: Flight[] = [];
  private now = 0;
  private seq = 0;
  /** `leader>follower` while an AppendEntries to that follower is unanswered. */
  private readonly waiting = new Set<string>();
  /** Followers that answered each leader during the current operation. */
  private heard = new Map<string, Set<string>>();
  private pending: { index: number; term: number; leader: string; cmd: string }[] = [];
  private marks = new Map<string, VisualState>();
  private extra: Message[] = [];
  private readonly committed: RaftEntry[] = [];
  private readonly elected: { term: number; leader: string; complete: boolean }[] = [];
  private t: SceneTracer | null = null;
  /** The "old-term entries are not committed by counting" rule was explained in this operation. */
  private oldTermTold = false;

  constructor(n: number, seed: number) {
    this.rand = seededRandom(seed);
    this.servers = Array.from({ length: n }, (_, i) => {
      const s: Server = {
        name: `S${i + 1}`,
        up: true,
        cut: false,
        role: 'follower',
        term: 1,
        votedFor: null,
        log: [],
        commit: 0,
        wait: 0,
        deadline: 0,
        beat: 0,
        votes: new Set(),
        leader: '',
        next: new Map(),
        match: new Map(),
      };
      this.resetTimer(s);
      return s;
    });
  }

  // ---- read-only views for specs ----

  snapshot(): RaftServerView[] {
    return this.servers.map((s) => ({
      name: s.name,
      up: s.up,
      cut: s.cut,
      role: s.role,
      term: s.term,
      commit: s.commit,
      log: [...s.log],
    }));
  }

  /** Every election won so far, with whether the winner held every entry committed at that time. */
  elections(): readonly { term: number; leader: string; complete: boolean }[] {
    return this.elected;
  }

  /** The longest prefix of entries that some server has seen committed. */
  committedLog(): readonly RaftEntry[] {
    return this.committed;
  }

  // ---- drawing ----

  view(): Scene {
    const n = this.servers.length;
    const spots = onCircle(n, 0, 0, n === 3 ? 120 : 150);
    const leader = this.reachableLeader();
    const boxes: Box[] = [
      { id: 'C', x: -300, y: 0, label: 'client', round: true },
      ...this.servers.map((s, i): Box => ({
        id: s.name,
        ...spots[i],
        label: s.name,
        width: 96,
        badge: s.up ? (s.cut ? `${s.role}, cut off` : s.role) : 'down',
        sub:
          s.up && s.role !== 'leader'
            ? `term ${s.term} · ${Math.max(0, s.deadline - this.now)} ms`
            : `term ${s.term}`,
        state: !s.up
          ? 'removed'
          : s.cut
            ? 'muted'
            : s.role === 'leader'
              ? 'found'
              : s.role === 'candidate'
                ? 'compare'
                : undefined,
      })),
    ];
    const links: Link[] = [];
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = this.servers[i];
        const b = this.servers[j];
        const ok = a.up && b.up && !a.cut && !b.cut;
        links.push({ from: a.name, to: b.name, dashed: !ok, state: ok ? undefined : 'muted' });
      }
    if (leader) links.push({ from: 'C', to: leader.name, directed: true });
    const messages: Message[] = this.flights.map((f) => {
      const p = Math.min(1, Math.max(0, (this.now - f.sent) / Math.max(1, f.arrive - f.sent)));
      return {
        id: f.id,
        from: f.from,
        to: f.to,
        ...this.look(f.body),
        ...(f.lost ? { state: 'muted' as const, at: Math.min(p, 0.5) } : { at: p }),
        shift: 7,
      };
    });
    return {
      chips: [
        { label: 'time', value: `${this.now} ms` },
        { label: 'leader', value: leader ? `${leader.name} (term ${leader.term})` : 'none' },
        { label: 'committed', value: this.committed.length },
        { label: 'majority', value: `${this.majority()} of ${n}` },
      ],
      panels: [
        clusterPanel(
          'servers (badge = role, below: term · election timer left)',
          boxes,
          links,
          [...messages, ...this.extra],
          28,
        ),
        this.logPanel(),
      ],
    };
  }

  private look(b: Body): { label: string; sub?: string; state?: VisualState } {
    switch (b.kind) {
      case 'rv':
        return { label: 'RV', sub: `t${b.term}`, state: 'compare' };
      case 'vote':
        return { label: b.granted ? 'yes' : 'no', state: b.granted ? 'visited' : 'removed' };
      case 'ae':
        return {
          label: b.entries.length ? 'AE' : 'HB',
          sub: b.entries.length ? `+${b.entries.length}` : `t${b.term}`,
          state: 'active',
        };
      case 'ack':
        return { label: b.success ? 'ok' : 'no', state: b.success ? 'visited' : 'removed' };
      case 'ok':
        return { label: 'ok', sub: b.cmd, state: 'sorted' };
    }
  }

  private logPanel(): MatrixPanel {
    const width = Math.max(1, ...this.servers.map((s) => s.log.length));
    return {
      kind: 'matrix',
      label: 'logs (command, t = term; green = committed on that server)',
      rows: this.servers.map((s) =>
        Array.from({ length: width }, (_, i) => {
          const e = s.log[i];
          if (!e) return { value: '', state: 'default' as const };
          const state: VisualState =
            this.marks.get(`${s.name}:${i + 1}`) ??
            (!s.up ? 'muted' : i < s.commit ? 'sorted' : 'frontier');
          return { value: e.cmd, sub: `t${e.term}`, state };
        }),
      ),
      rowHeaders: this.servers.map((s) => `${s.name} · commit ${s.commit}`),
      colHeaders: Array.from({ length: width }, (_, i) => String(i + 1)),
      cellSize: 46,
    };
  }

  // ---- operations ----

  op(id: string, value: string): Frame<Scene>[] {
    this.marks = new Map();
    this.extra = [];
    this.heard = new Map();
    this.oldTermTold = false;
    const t = new SceneTracer(() => this.view());
    this.t = t;
    switch (id) {
      case 'write':
        return this.write(t, value);
      case 'time':
        return this.pass(t);
      case 'crash':
        return this.crash(t, this.pick(value));
      case 'restart':
        return this.restart(t, this.pick(value));
      case 'cut':
        return this.cutOff(t, this.pick(value));
      case 'heal':
        return this.heal(t, this.pick(value));
      default:
        throw new InputError(`There is no operation called "${id}".`);
    }
  }

  private write(t: SceneTracer, text: string): Frame<Scene>[] {
    const m = /^(?:s(\d)\s*[:\s]\s*)?([a-z][a-z0-9]{0,2})\s*=\s*([a-z0-9]{1,3})$/i.exec(
      text.trim(),
    );
    if (!m)
      throw new InputError(
        'Write a command like x=5 (a name of up to 3 letters, "=", a short value), or S2 x=5 to send it to S2.',
      );
    const cmd = `${m[2].toLowerCase()}=${m[3].toLowerCase()}`;
    if (this.servers.some((s) => s.log.length >= MAX_LOG))
      throw new InputError(
        `A log already holds ${MAX_LOG} entries – enough for this demo. Start over to write more.`,
      );
    const n = this.servers.length;
    const maj = this.majority();
    let leader: Server | undefined;
    if (m[1]) {
      const s = this.pick(`S${m[1]}`);
      if (!s.up) throw new InputError(`${s.name} is down, so it cannot take the command.`);
      if (s.role !== 'leader')
        throw new InputError(
          `${s.name} is a ${s.role}, not a leader. It would only send the client to ${s.leader || 'the leader'}.`,
        );
      leader = s;
    } else {
      leader = this.reachableLeader();
      const reachable = this.servers.filter((s) => s.up && !s.cut).length;
      if (!leader && reachable < maj)
        throw new InputError(
          `There is no leader, and only ${reachable} of ${n} servers can be reached – a leader needs ${maj} votes. Restart or reconnect a server first.`,
        );
    }
    if (!leader) {
      t.snap(
        `The client wants to write ${cmd}, but no server is the leader yet. Time passes until the servers elect one.`,
        0,
        { command: cmd },
      );
      const start = this.now;
      this.runUntil(() => this.settled(), HORIZON);
      leader = this.reachableLeader();
      if (!leader)
        return t.finish(
          `${this.now - start} ms passed and no leader was elected, so the client is still waiting with ${cmd}. ${this.status()}`,
          6,
        );
    }
    const l = leader;
    const index = l.log.length + 1;
    l.log.push({ term: l.term, cmd });
    this.marks.set(`${l.name}:${index}`, 'new');
    this.pending.push({ index, term: l.term, leader: l.name, cmd });
    this.extra = [{ id: 'client', from: 'C', to: l.name, label: cmd, at: 0.85, state: 'active' }];
    t.snap(
      `${this.now} ms: the client sends ${cmd} to ${l.name}, the leader of term ${l.term}. ${l.name} appends it to its own log as entry ${index} (term ${l.term}). It is not committed yet: a single copy could be lost in a crash.`,
      1,
      { command: cmd, index, term: l.term },
    );
    this.extra = [];
    const targets = this.others(l).filter((f) => !this.waiting.has(`${l.name}>${f.name}`));
    for (const f of targets) this.sendAppend(l, f.name);
    const lost = targets.filter((f) => l.cut || f.cut || !f.up).map((f) => f.name);
    const later = this.others(l)
      .filter((f) => !targets.includes(f))
      .map((f) => f.name);
    t.snap(
      l.cut
        ? `${l.name} sends AppendEntries with entry ${index} to ${targets.map((f) => f.name).join(', ')} – but ${l.name} is cut off, so every message is lost.`
        : `${l.name} does not wait for the next heartbeat: it sends AppendEntries with entry ${index} to ${targets.map((f) => f.name).join(', ') || 'nobody new'} right away.${later.length ? ` ${later.join(', ')} still owe${later.length === 1 ? 's' : ''} an answer to an earlier message, so ${later.length === 1 ? 'it gets' : 'they get'} the entry with the next one.` : ''}${lost.length ? ` The message${lost.length === 1 ? '' : 's'} to ${lost.join(', ')} ${lost.length === 1 ? 'is' : 'are'} lost (${lost.length === 1 ? 'that server is' : 'those servers are'} down or cut off).` : ''} Each message also names the entry just before the new ones, so a follower can check that its log matches.`,
      2,
      { index, sent: targets.length },
    );
    this.runUntil(() => this.flights.length === 0, 600);
    const copies = this.servers.filter(
      (s) => s.log[index - 1]?.cmd === cmd && s.log[index - 1]?.term === l.term,
    );
    const done = l.commit >= index && l.log[index - 1]?.cmd === cmd;
    return t.finish(
      done
        ? `${cmd} is committed at index ${index}: ${copies.length} of ${n} servers store it (${copies.map((s) => s.name).join(', ')}), and ${maj} were needed. Followers mark it committed with the next AppendEntries. ${this.status()}`
        : `${cmd} is not committed: only ${plural(copies.length, 'server')} of ${n} hold${copies.length === 1 ? 's' : ''} it and ${maj} are needed. While it is uncommitted, a new leader may overwrite it. ${this.status()}`,
      done ? 5 : 4,
      { index, copies: copies.length, needed: maj, committed: done ? 'yes' : 'no' },
    );
  }

  private pass(t: SceneTracer): Frame<Scene>[] {
    const start = this.now;
    t.snap(
      'Time passes. A leader sends AppendEntries (heartbeats) every 50 ms; a follower that hears nothing for its whole election timeout (150–300 ms, a different random value each time) starts an election.',
      2,
      { time: this.now },
    );
    if (!this.servers.some((s) => s.up))
      return t.finish('Every server is down, so nothing happens. Restart a server first.', 0);
    this.runUntil(() => this.flights.length === 0 && this.settled(), HORIZON);
    return t.finish(
      `${this.now - start} ms passed. ${this.status()}`,
      this.reachableLeader() ? 4 : 6,
      { time: this.now, elapsed: this.now - start },
    );
  }

  private crash(t: SceneTracer, s: Server): Frame<Scene>[] {
    if (!s.up) throw new InputError(`${s.name} is already down. Use Restart to bring it back.`);
    const was = s.role;
    s.up = false;
    for (const key of [...this.waiting]) if (key.includes(s.name)) this.waiting.delete(key);
    t.snap(
      `${this.now} ms: ${s.name} crashes${was === 'leader' ? ' – and it was the leader' : ''}. Its term (${s.term}), its vote and its ${plural(s.log.length, 'log entry', 'log entries')} are on disk and survive; its commit index and timers were only in memory. Messages to it are now lost.`,
      0,
      { server: s.name, term: s.term },
    );
    const alive = this.servers.filter((x) => x.up).length;
    const maj = this.majority();
    const first = this.servers
      .filter((x) => x.up && x.role !== 'leader')
      .sort((a, b) => a.deadline - b.deadline)[0];
    return t.finish(
      alive < maj
        ? `Only ${alive} of ${this.servers.length} servers are up – fewer than the ${maj} needed for a majority. No leader can be elected and nothing new can be committed until a server comes back.`
        : was === 'leader' && first
          ? `The followers do not know yet. They notice when their election timers run out – ${first.name} first, in ${first.deadline - this.now} ms. Press "Time passes" to watch the new election.`
          : `${alive} of ${this.servers.length} servers are still up and ${maj} are a majority, so the cluster keeps working. ${this.status()}`,
      2,
      { up: alive, needed: maj },
    );
  }

  private restart(t: SceneTracer, s: Server): Frame<Scene>[] {
    if (s.up) throw new InputError(`${s.name} is already running.`);
    s.up = true;
    s.role = 'follower';
    s.commit = 0;
    s.votes = new Set();
    s.leader = '';
    this.resetTimer(s);
    t.snap(
      `${this.now} ms: ${s.name} restarts. It reads term ${s.term}, its vote (${s.votedFor ?? 'none'}) and its ${plural(s.log.length, 'log entry', 'log entries')} back from disk and starts as a follower. Its commit index is 0 again – the leader will tell it. New election timer: ${s.wait} ms.`,
      1,
      { server: s.name, term: s.term, log: s.log.length },
    );
    return t.finish(
      `${s.name} is back. If its log is behind, the leader's next AppendEntries will fail the check and the leader will step back entry by entry until the logs match, then send what is missing. ${this.status()}`,
      2,
    );
  }

  private cutOff(t: SceneTracer, s: Server): Frame<Scene>[] {
    if (!s.up) throw new InputError(`${s.name} is down; restart it before cutting it off.`);
    if (s.cut) throw new InputError(`${s.name} is already cut off.`);
    s.cut = true;
    t.snap(
      `${this.now} ms: the network to ${s.name} breaks. ${s.name} keeps running and still believes it is a ${s.role} of term ${s.term}, but every message to or from it is lost.`,
      0,
      { server: s.name },
    );
    return t.finish(
      s.role === 'leader'
        ? `The others stop hearing heartbeats and will elect a new leader with a higher term. ${s.name} becomes a stale leader: it cannot commit anything, because no majority hears it.`
        : `${s.name} will stop hearing heartbeats. When its timer runs out it starts elections that nobody hears, raising its term each time. ${this.status()}`,
      1,
    );
  }

  private heal(t: SceneTracer, s: Server): Frame<Scene>[] {
    if (!s.cut) throw new InputError(`${s.name} is not cut off.`);
    s.cut = false;
    t.snap(
      `${this.now} ms: ${s.name} is connected again. It is still a ${s.role} of term ${s.term}; the first message with a higher term will tell it what it missed.`,
      0,
      { server: s.name, term: s.term },
    );
    return t.finish(
      `Press "Time passes": messages flow again. A stale leader steps down as soon as it sees a higher term, and its uncommitted entries are replaced by the current leader's. ${this.status()}`,
      1,
    );
  }

  // ---- simulation ----

  private runUntil(stop: () => boolean, span: number): void {
    const end = this.now + span;
    for (let i = 0; i < MAX_EVENTS && !stop(); i++) if (!this.step(end)) break;
  }

  /** Runs the next event (a message arriving or a timer running out) if it is due by `end`. */
  private step(end: number): boolean {
    let f: Flight | undefined;
    for (const x of this.flights)
      if (!f || x.arrive < f.arrive || (x.arrive === f.arrive && x.id < f.id)) f = x;
    let s: Server | undefined;
    let at = Infinity;
    for (const x of this.servers) {
      if (!x.up) continue;
      const due = x.role === 'leader' ? x.beat : x.deadline;
      if (due < at) {
        at = due;
        s = x;
      }
    }
    if (f && f.arrive <= at) {
      if (f.arrive > end) return false;
      const flight = f;
      this.now = Math.max(this.now, flight.arrive);
      this.flights = this.flights.filter((x) => x !== flight);
      this.deliver(flight);
      return true;
    }
    if (!s || at > end) return false;
    this.now = Math.max(this.now, at);
    if (s.role === 'leader') this.heartbeat(s);
    else this.campaign(s);
    return true;
  }

  private snap(note: string, line: number, vars: Record<string, string | number> = {}): void {
    this.t?.snap(`${this.now} ms: ${note}`, line, vars);
  }

  private deliver(f: Flight): void {
    const b = f.body;
    if (b.kind === 'ok') {
      this.snap(
        `the client gets "ok" for ${b.cmd} (entry ${b.index}). It is committed: stored on a majority, it survives the crash of any minority.`,
        5,
        { index: b.index },
      );
      return;
    }
    const r = this.server(f.to);
    if (f.lost || !r.up || r.cut) {
      // lost in the network: nobody sees it
      if (b.kind === 'ae') this.waiting.delete(`${f.from}>${f.to}`);
      if (b.kind === 'ack') this.waiting.delete(`${f.to}>${f.from}`);
      return;
    }
    switch (b.kind) {
      case 'rv':
        return this.onVoteRequest(r, f.from, b);
      case 'vote':
        return this.onVote(r, f.from, b);
      case 'ae':
        return this.onAppend(r, f.from, b);
      case 'ack':
        return this.onAck(r, f.from, b);
    }
  }

  /** The rule for every message: a higher term makes the receiver adopt it as a follower. */
  private adopt(r: Server, term: number, from: string): string {
    if (term <= r.term) return '';
    const was = r.role;
    const old = r.term;
    r.term = term;
    r.votedFor = null;
    r.role = 'follower';
    r.votes = new Set();
    if (was === 'leader') {
      this.resetTimer(r);
      this.pending = this.pending.filter((p) => p.leader !== r.name);
    }
    return was === 'follower'
      ? `${r.name} sees term ${term} from ${from}, newer than its own ${old}, and adopts it. `
      : `${r.name} sees term ${term} from ${from}, newer than its own ${old}, so the ${was} steps down to follower. `;
  }

  private campaign(s: Server): void {
    const waited = s.wait;
    const again = s.role === 'candidate';
    s.term++;
    s.role = 'candidate';
    s.votedFor = s.name;
    s.votes = new Set([s.name]);
    s.leader = '';
    this.resetTimer(s);
    const lastIndex = s.log.length;
    const lastTerm = this.termAt(s, lastIndex);
    for (const o of this.others(s))
      this.send(s, o.name, { kind: 'rv', term: s.term, lastIndex, lastTerm });
    const maj = this.majority();
    this.snap(
      `${again ? `${s.name}'s election in term ${s.term - 1} found no majority within ${waited} ms` : `${s.name} heard no leader for ${waited} ms, so its election timer ran out`}. It becomes a candidate, moves to term ${s.term}, votes for itself (1 of ${maj} needed) and asks the others for votes${s.cut ? ' – but it is cut off, so the requests are lost' : ''}. Its own last entry: index ${lastIndex}, term ${lastTerm}.`,
      6,
      { candidate: s.name, term: s.term, votes: 1, needed: maj },
    );
  }

  private onVoteRequest(
    r: Server,
    c: string,
    b: { term: number; lastIndex: number; lastTerm: number },
  ): void {
    const pre = this.adopt(r, b.term, c);
    const myLast = r.log.length;
    const myTerm = this.termAt(r, myLast);
    const upToDate = b.lastTerm > myTerm || (b.lastTerm === myTerm && b.lastIndex >= myLast);
    let granted = false;
    let why: string;
    if (b.term < r.term)
      why = `says no: the request is for term ${b.term}, but ${r.name} is already in term ${r.term}.`;
    else if (r.votedFor !== null && r.votedFor !== c)
      why = `says no: it already voted for ${r.votedFor} in term ${r.term}, and a server votes only once per term.`;
    else if (!upToDate)
      why = `says no: its own log is more up to date (last entry index ${myLast}, term ${myTerm}; ${c}'s: index ${b.lastIndex}, term ${b.lastTerm}). A leader must already hold every committed entry.`;
    else {
      granted = true;
      r.votedFor = c;
      this.resetTimer(r);
      why = `votes yes: it has not voted for anyone else in term ${r.term}, and ${c}'s log (last entry index ${b.lastIndex}, term ${b.lastTerm}) is at least as up to date as its own (index ${myLast}, term ${myTerm}). It restarts its election timer.`;
    }
    this.send(r, c, { kind: 'vote', term: r.term, granted });
    this.snap(`${pre}${r.name} gets ${c}'s vote request for term ${b.term} and ${why}`, 7, {
      voter: r.name,
      candidate: c,
      granted: granted ? 'yes' : 'no',
    });
  }

  private onVote(c: Server, from: string, b: { term: number; granted: boolean }): void {
    const pre = this.adopt(c, b.term, from);
    if (pre) {
      this.snap(`${pre}Its election is over.`, 9, { term: c.term });
      return;
    }
    const maj = this.majority();
    if (c.role !== 'candidate' || b.term !== c.term) {
      this.snap(
        `${from}'s ${b.granted ? 'yes' : 'no'} for term ${b.term} reaches ${c.name}, but ${c.role === 'leader' && b.term === c.term ? `${c.name} has already won` : `${c.name} is no longer a candidate in that term`}, so it changes nothing.`,
        7,
      );
      return;
    }
    if (!b.granted) {
      this.snap(
        `${from} said no to ${c.name}. ${c.name} still has ${c.votes.size} of the ${maj} votes it needs.`,
        7,
        { votes: c.votes.size, needed: maj },
      );
      return;
    }
    c.votes.add(from);
    if (c.votes.size < maj) {
      this.snap(
        `${c.name} gets a yes from ${from}: ${c.votes.size} of the ${maj} votes it needs (its own included).`,
        7,
        { votes: c.votes.size, needed: maj },
      );
      return;
    }
    c.role = 'leader';
    c.leader = c.name;
    c.beat = this.now;
    for (const o of this.others(c)) {
      c.next.set(o.name, c.log.length + 1);
      c.match.set(o.name, 0);
      this.waiting.delete(`${c.name}>${o.name}`);
    }
    this.elected.push({
      term: c.term,
      leader: c.name,
      complete: this.committed.every(
        (e, i) => c.log[i]?.term === e.term && c.log[i]?.cmd === e.cmd,
      ),
    });
    this.snap(
      `${from}'s yes gives ${c.name} ${c.votes.size} of ${this.servers.length} votes – a majority of ${maj}. ${c.name} is the leader of term ${c.term}. Two leaders in one term are impossible: every server votes once per term, and two majorities always share a server.`,
      8,
      { leader: c.name, term: c.term, votes: c.votes.size },
    );
  }

  private heartbeat(l: Server): void {
    l.beat = this.now + HEARTBEAT;
    const targets = this.others(l).filter((f) => !this.waiting.has(`${l.name}>${f.name}`));
    if (!targets.length) return;
    const behind: string[] = [];
    for (const f of targets) {
      const from = l.next.get(f.name) ?? l.log.length + 1;
      if (from <= l.log.length) behind.push(`${f.name} gets ${range(from, l.log.length)}`);
      this.sendAppend(l, f.name);
    }
    // a cut-off leader shouts into the void: its lost messages are drawn, but not narrated
    if (l.cut) return;
    const lost = targets.filter((f) => f.cut || !f.up).map((f) => f.name);
    this.snap(
      `${l.name}, leader of term ${l.term}, sends AppendEntries to ${targets.map((f) => f.name).join(', ')}: "I am still the leader; my log has ${plural(l.log.length, 'entry', 'entries')}, ${l.commit} committed".${behind.length ? ` ${behind.join('; ')} – what the leader believes it is missing.` : ` Nobody is missing anything, so ${targets.length === 1 ? 'it is an empty heartbeat' : 'these are empty heartbeats'}.`}${lost.length ? ` The message${lost.length === 1 ? '' : 's'} to ${lost.join(', ')} will be lost.` : ''}`,
      2,
      { leader: l.name, term: l.term, commit: l.commit },
    );
  }

  private sendAppend(l: Server, to: string): void {
    const next = l.next.get(to) ?? l.log.length + 1;
    const prevIndex = next - 1;
    this.send(l, to, {
      kind: 'ae',
      term: l.term,
      prevIndex,
      prevTerm: this.termAt(l, prevIndex),
      entries: l.log.slice(prevIndex),
      commit: l.commit,
    });
    this.waiting.add(`${l.name}>${to}`);
  }

  private onAppend(
    r: Server,
    from: string,
    b: {
      term: number;
      prevIndex: number;
      prevTerm: number;
      entries: readonly RaftEntry[];
      commit: number;
    },
  ): void {
    const pre = this.adopt(r, b.term, from);
    if (b.term < r.term) {
      this.send(r, from, {
        kind: 'ack',
        term: r.term,
        success: false,
        prevIndex: b.prevIndex,
        match: 0,
      });
      this.snap(
        `${r.name} rejects AppendEntries from ${from}: its term ${b.term} is older than ${r.name}'s term ${r.term}. The reply carries term ${r.term}, so ${from} will learn that it is out of date.`,
        9,
        { term: r.term, theirs: b.term },
      );
      return;
    }
    let lead = '';
    if (r.role === 'candidate') {
      r.role = 'follower';
      r.votes = new Set();
      lead = `${r.name} gives up its own candidacy: ${from} already leads term ${b.term}. `;
    }
    r.leader = from;
    this.resetTimer(r);
    const have = this.termAt(r, b.prevIndex);
    if (b.prevIndex > r.log.length || have !== b.prevTerm) {
      this.send(r, from, {
        kind: 'ack',
        term: r.term,
        success: false,
        prevIndex: b.prevIndex,
        match: 0,
      });
      const miss =
        b.prevIndex > r.log.length
          ? `it has no entry ${b.prevIndex} (its log ends at ${r.log.length})`
          : `its entry ${b.prevIndex} is from term ${have}, but the leader's is from term ${b.prevTerm}`;
      this.snap(
        `${pre}${lead}${r.name} checks the entry just before the new ones: ${miss}. The logs differ there, so it says no and waits for an earlier starting point.`,
        3,
        { prevIndex: b.prevIndex, prevTerm: b.prevTerm },
      );
      return;
    }
    const added: number[] = [];
    let dropped: RaftEntry[] = [];
    b.entries.forEach((e, k) => {
      const idx = b.prevIndex + 1 + k;
      const mine = r.log[idx - 1];
      if (mine && mine.term !== e.term) {
        dropped = [...dropped, ...r.log.slice(idx - 1)];
        r.log = r.log.slice(0, idx - 1);
      }
      if (!r.log[idx - 1]) {
        r.log.push(e);
        added.push(idx);
        this.marks.set(`${r.name}:${idx}`, 'new');
      }
    });
    const last = b.prevIndex + b.entries.length;
    let learnt = '';
    const c = Math.min(b.commit, last);
    if (c > r.commit) {
      r.commit = c;
      this.noteCommitted(r);
      learnt = ` It learns that entries up to ${c} are committed.`;
    }
    this.send(r, from, {
      kind: 'ack',
      term: r.term,
      success: true,
      prevIndex: b.prevIndex,
      match: last,
    });
    const did = dropped.length
      ? `First it deletes ${plural(dropped.length, 'conflicting entry', 'conflicting entries')} (${dropped.map((e) => `${e.cmd} t${e.term}`).join(', ')}): ${dropped.length === 1 ? 'it was' : 'they were'} never committed, and the leader's log wins. `
      : '';
    const body = added.length
      ? `${did}${r.name} appends ${range(added[0], added[added.length - 1])} (${added.map((i) => r.log[i - 1].cmd).join(', ')}) and answers ok.`
      : b.entries.length
        ? `${r.name} already has ${range(b.prevIndex + 1, last)}, so it just answers ok.`
        : `${r.name} hears the heartbeat from ${from} (term ${b.term}): entry ${b.prevIndex} matches, so it resets its election timer and answers ok.`;
    this.snap(`${pre}${lead}${body}${learnt}`, 3, {
      follower: r.name,
      prevIndex: b.prevIndex,
      appended: added.length,
      commit: r.commit,
    });
  }

  private onAck(
    l: Server,
    from: string,
    b: { term: number; success: boolean; prevIndex: number; match: number },
  ): void {
    this.waiting.delete(`${l.name}>${from}`);
    const pre = this.adopt(l, b.term, from);
    if (pre) {
      this.snap(`${pre}Its uncommitted entries may now be replaced.`, 9, { term: l.term });
      return;
    }
    if (l.role !== 'leader' || b.term !== l.term) return;
    const heard = this.heard.get(l.name) ?? new Set<string>();
    heard.add(from);
    this.heard.set(l.name, heard);
    if (!b.success) {
      const next = Math.max(1, Math.min(l.next.get(from) ?? 1, b.prevIndex));
      l.next.set(from, next);
      this.sendAppend(l, from);
      this.snap(
        `${from} said no at entry ${b.prevIndex}. ${l.name} steps back: nextIndex[${from}] = ${next}, so it sends again, starting after entry ${next - 1}, with ${next <= l.log.length ? range(next, l.log.length) : 'no entries'}.`,
        4,
        { follower: from, nextIndex: next },
      );
      return;
    }
    const match = Math.max(l.match.get(from) ?? 0, b.match);
    l.match.set(from, match);
    l.next.set(from, match + 1);
    const maj = this.majority();
    const before = l.commit;
    let top = 0;
    for (let i = l.log.length; i > l.commit && !top; i--)
      if (this.copies(l, i).length >= maj) top = i;
    let extra = '';
    if (top && l.log[top - 1].term === l.term) {
      l.commit = top;
      this.noteCommitted(l);
    } else if (top && !this.oldTermTold) {
      this.oldTermTold = true;
      extra = ` Entry ${top} is on a majority, but it is from the older term ${l.log[top - 1].term}: Raft never commits an old-term entry by counting – it waits until an entry of term ${l.term} on top of it is on a majority.`;
    }
    if (l.commit > before) {
      const holders = this.copies(l, l.commit);
      const answered = this.pending.filter(
        (p) => p.leader === l.name && p.index <= l.commit && l.log[p.index - 1]?.term === p.term,
      );
      this.pending = this.pending.filter((p) => !answered.includes(p));
      for (const p of answered) this.send(l, 'C', { kind: 'ok', index: p.index, cmd: p.cmd });
      this.snap(
        `${from} now holds entries up to ${match}. Entry ${l.commit} is on ${holders.length} of ${this.servers.length} servers (${holders.join(', ')}) – a majority of ${maj} – and it is from the current term ${l.term}, so ${l.name} commits it${l.commit - before > 1 ? `, and with it every entry from ${before + 1}` : ''}.${answered.length ? ` It answers the client: ok.` : ''}`,
        5,
        { [`matchIndex[${from}]`]: match, commit: l.commit, copies: holders.length },
      );
      return;
    }
    this.snap(
      `${from} confirms: its log matches ${l.name}'s up to entry ${match} (matchIndex[${from}] = ${match}).${extra}`,
      4,
      { [`matchIndex[${from}]`]: match, commit: l.commit },
    );
  }

  // ---- helpers ----

  private copies(l: Server, index: number): string[] {
    return this.servers
      .filter((s) => s === l || (l.match.get(s.name) ?? 0) >= index)
      .map((s) => s.name);
  }

  private noteCommitted(s: Server): void {
    for (let i = this.committed.length; i < s.commit; i++) this.committed.push(s.log[i]);
  }

  private send(from: Server, to: string, body: Body): void {
    const r = to === 'C' ? null : this.server(to);
    const lost = from.cut || (r !== null && (!r.up || r.cut));
    const delay = LATENCY_MIN + Math.floor(this.rand() * (LATENCY_MAX - LATENCY_MIN + 1));
    this.flights.push({
      id: ++this.seq,
      from: from.name,
      to,
      sent: this.now,
      arrive: this.now + delay,
      lost,
      body,
    });
  }

  private resetTimer(s: Server): void {
    s.wait = TIMEOUT_MIN + Math.floor(this.rand() * (TIMEOUT_MAX - TIMEOUT_MIN + 1));
    s.deadline = this.now + s.wait;
  }

  private termAt(s: Server, index: number): number {
    return index === 0 ? 0 : (s.log[index - 1]?.term ?? -1);
  }

  private majority(): number {
    return Math.floor(this.servers.length / 2) + 1;
  }

  private others(s: Server): Server[] {
    return this.servers.filter((o) => o !== s);
  }

  private server(name: string): Server {
    const s = this.servers.find((x) => x.name === name);
    if (!s) throw new InputError(`There is no server ${name}.`);
    return s;
  }

  /** The leader a client can reach: up, connected, and with the highest term. */
  private reachableLeader(): Server | undefined {
    return this.servers
      .filter((s) => s.up && !s.cut && s.role === 'leader')
      .sort((a, b) => b.term - a.term)[0];
  }

  /** A reachable leader has heard back from a majority in this operation. */
  private settled(): boolean {
    const l = this.reachableLeader();
    return !!l && (this.heard.get(l.name)?.size ?? 0) + 1 >= this.majority();
  }

  private pick(text: string): Server {
    const v = text.trim().toLowerCase();
    if (v === 'leader') {
      const l = this.reachableLeader() ?? this.servers.find((s) => s.up && s.role === 'leader');
      if (!l)
        throw new InputError('There is no leader right now – type a server instead, e.g. S2.');
      return l;
    }
    const m = /^s?(\d{1,2})$/.exec(v);
    const n = this.servers.length;
    if (!m) throw new InputError(`Type a server such as S2 (S1 to S${n}), or the word leader.`);
    const i = Number(m[1]);
    if (i < 1 || i > n) throw new InputError(`There is no S${i}: the servers are S1 to S${n}.`);
    return this.servers[i - 1];
  }

  private status(): string {
    const l = this.reachableLeader();
    const parts = [
      l
        ? `${l.name} leads term ${l.term} with ${plural(l.commit, 'committed entry', 'committed entries')}.`
        : 'There is no leader that the client can reach.',
    ];
    if (l && l.commit < this.committed.length)
      parts.push(
        `Entries up to ${this.committed.length} were committed under an earlier leader; ${l.name} holds them but can only mark them committed together with an entry of its own term ${l.term} – the next write (real systems write an empty no-op entry right after an election).`,
      );
    const down = this.servers.filter((s) => !s.up).map((s) => s.name);
    const cut = this.servers.filter((s) => s.up && s.cut);
    if (down.length) parts.push(`Down: ${down.join(', ')}.`);
    if (cut.length)
      parts.push(`Cut off: ${cut.map((s) => `${s.name} (${s.role}, term ${s.term})`).join(', ')}.`);
    return parts.join(' ');
  }
}

export const RAFT: StructureScenario = {
  kind: 'structure',
  topicId: 'raft',
  legend: [
    { state: 'found', label: 'Leader' },
    { state: 'compare', label: 'Candidate / vote request' },
    { state: 'active', label: 'AppendEntries on its way' },
    { state: 'visited', label: 'Yes / ok answer' },
    { state: 'removed', label: 'Server down, or a no' },
    { state: 'muted', label: 'Cut off / message lost' },
    { state: 'new', label: 'Entry just written' },
    { state: 'frontier', label: 'Entry not committed (here)' },
    { state: 'sorted', label: 'Entry committed (here)' },
  ],
  fields: [
    { id: 'servers', label: 'Servers', kind: 'number', default: '5', min: 3, max: 5 },
    {
      id: 'seed',
      label: 'Seed for timers and delays',
      kind: 'number',
      default: '1',
      min: 1,
      max: 999,
    },
  ],
  examples: [
    { label: 'Three servers', values: { servers: '3', seed: '4' } },
    { label: 'Two candidates at once', values: { servers: '5', seed: '7' } },
  ],
  help: 'Write commands like x=5 (or S2 x=5 to send it to S2). Crash, restart, cut off and reconnect take a server: S2, or the word leader. "Time passes" runs the clock until the cluster is calm again.',
  ops: [
    { id: 'write', label: 'Client write', needsValue: true },
    { id: 'time', label: 'Time passes' },
    { id: 'crash', label: 'Crash', needsValue: true },
    { id: 'restart', label: 'Restart', needsValue: true },
    { id: 'cut', label: 'Cut off', needsValue: true },
    { id: 'heal', label: 'Reconnect', needsValue: true },
  ],
  valueLabel: 'command (x=5) or server (S2 / leader)',
  valuePlaceholder: 'x=5  or  S2',
  code: {
    write: SIM,
    time: SIM,
    crash: [
      'crash(server): the process stops',
      '  term, vote and log are on disk: they survive',
      '  commit index and timers are lost; messages to it are lost',
    ],
    restart: [
      'restart(server): read term, vote and log from disk',
      '  start as a follower, commit index 0, fresh election timer',
      '  the leader repairs its log with AppendEntries',
    ],
    cut: [
      'cut off(server): every message to or from it is lost',
      '  it keeps running and still believes its role',
    ],
    heal: [
      'reconnect(server): messages get through again',
      '  a higher term in any message makes it step down',
    ],
  },
  initial: [['write', 'x=1']],
  randomValue: (rand) => `${'xyz'[randomInt(rand, 0, 2)]}=${randomInt(rand, 1, 9)}`,
  create: (v) =>
    new RaftMachine(
      parseOneInt(v['servers'], 'the number of servers', 3, 5),
      parseOneInt(v['seed'], 'the seed', 1, 999),
    ),
};
