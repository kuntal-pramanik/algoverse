import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Link, Message, clusterPanel, inColumn } from './cluster';

export const CHAT_USERS = ['ann', 'bob', 'cat', 'dan'] as const;
const BEAT = 10;
const MAX_MESSAGES = 40;
const SHOWN = 6;

type Status = 'sent' | 'delivered' | 'read';

export interface ChatMessage {
  readonly id: number;
  readonly from: string;
  readonly to: string;
  readonly text: string;
  status: Status;
}

interface Presence {
  online: boolean;
  server: number;
  beat: number;
  seen: number;
}

const TICKS: Record<Status, string> = {
  sent: '✓ sent',
  delivered: '✓✓ delivered',
  read: '✓✓ read',
};

export class ChatMachine implements Machine {
  readonly messages: ChatMessage[] = [];
  /** What the user's device holds: a live socket to a server, or a dead one it has not noticed. */
  private readonly conn = new Map<string, { server: number; alive: boolean }>();
  readonly presence = new Map<string, Presence>(
    CHAT_USERS.map((u) => [u, { online: false, server: -1, beat: 0, seen: 0 }]),
  );
  now = 0;
  private flying: Message[] = [];
  private marks: Record<string, VisualState> = {};
  private focus = -1;

  constructor(
    private readonly servers: number,
    private readonly timeout: number,
  ) {}

  private sname = (s: number) => `C${s + 1}`;

  status(user: string): 'online' | 'offline' {
    return this.presence.get(user)!.online ? 'online' : 'offline';
  }

  view(): Scene {
    const userSpots = inColumn(CHAT_USERS.length, -170, 0, 78);
    const serverSpots = inColumn(this.servers, 20, 0, 120);
    const boxes: Box[] = [
      ...CHAT_USERS.map((u, i) => {
        const c = this.conn.get(u);
        return {
          id: u,
          ...userSpots[i],
          label: u,
          round: true,
          sub: c ? (c.alive ? 'app open' : 'no signal') : 'app closed',
          state: this.marks[u] ?? (c ? (c.alive ? undefined : 'removed') : 'muted'),
        };
      }),
      ...Array.from({ length: this.servers }, (_, s) => ({
        id: this.sname(s),
        ...serverSpots[s],
        label: `chat ${this.sname(s)}`,
        width: 86,
        sub: plural([...this.conn.values()].filter((c) => c.server === s).length, 'socket'),
        state: this.marks[this.sname(s)],
      })),
      {
        id: 'presence',
        x: 210,
        y: -70,
        label: 'presence',
        sub: 'who is where',
        width: 96,
        state: this.marks['presence'],
      },
      {
        id: 'store',
        x: 210,
        y: 70,
        label: 'messages',
        sub: `${this.messages.length} saved`,
        width: 96,
        state: this.marks['store'],
      },
    ];
    const links: Link[] = [];
    for (const u of CHAT_USERS) {
      const c = this.conn.get(u);
      if (c)
        links.push({
          from: u,
          to: this.sname(c.server),
          dashed: !c.alive,
          state: c.alive ? 'visited' : 'removed',
        });
    }
    for (let s = 0; s < this.servers; s++) {
      links.push({ from: this.sname(s), to: 'presence' }, { from: this.sname(s), to: 'store' });
      if (s > 0) links.push({ from: this.sname(s - 1), to: this.sname(s), curve: 30 });
    }
    if (this.servers === 3) links.push({ from: 'C1', to: 'C3', curve: -60 });
    const recent = this.messages.slice(-SHOWN);
    return {
      chips: [
        { label: 'time', value: `${this.now} s` },
        { label: 'online', value: CHAT_USERS.filter((u) => this.presence.get(u)!.online).length },
        {
          label: 'waiting in inboxes',
          value: this.messages.filter((m) => m.status === 'sent').length,
        },
      ],
      panels: [
        clusterPanel('phones, chat servers and stores', boxes, links, this.flying),
        matrixPanel(
          'presence store',
          CHAT_USERS.map((u) => {
            const p = this.presence.get(u)!;
            return [
              p.online ? 'online' : 'offline',
              p.online ? this.sname(p.server) : '–',
              p.online ? `${p.beat} s` : `seen ${p.seen} s`,
            ];
          }),
          (r) => {
            const u = CHAT_USERS[r];
            return this.marks[`p:${u}`] ?? (this.presence.get(u)!.online ? 'sorted' : 'muted');
          },
          { rows: [...CHAT_USERS], cols: ['status', 'server', 'beat'] },
        ),
        matrixPanel(
          'message store (latest)',
          recent.length
            ? recent.map((m) => [`#${m.id}`, `${m.from} → ${m.to}`, m.text, TICKS[m.status]])
            : [['–', 'no messages yet', '', '']],
          (r) => {
            const m = recent[r];
            if (!m) return undefined;
            if (m.id === this.focus) return 'active';
            return m.status === 'sent' ? 'frontier' : m.status === 'read' ? 'found' : 'visited';
          },
          { cols: ['id', 'chat', 'text', 'status'] },
        ),
      ],
    };
  }

  op(id: string, value: string): Frame<Scene>[] {
    this.flying = [];
    this.marks = {};
    this.focus = -1;
    const t = new SceneTracer(() => this.view());
    if (id === 'tick') return this.tick(t);
    if (id === 'send') return this.send(t, value);
    const user = this.user(value);
    if (id === 'connect') return this.connect(t, user);
    if (id === 'disconnect') return this.disconnect(t, user);
    if (id === 'drop') return this.drop(t, user);
    if (id === 'read') return this.read(t, user);
    throw new InputError(`Unknown operation "${id}".`);
  }

  private user(text: string): string {
    const u = (text ?? '').trim().toLowerCase();
    if (!u) throw new InputError(`Type a user name: ${CHAT_USERS.join(', ')}.`);
    if (!(CHAT_USERS as readonly string[]).includes(u))
      throw new InputError(`"${u.slice(0, 12)}" is not a user here; use ${CHAT_USERS.join(', ')}.`);
    return u;
  }

  private live(u: string): { server: number; alive: boolean } | undefined {
    const c = this.conn.get(u);
    return c?.alive ? c : undefined;
  }

  private send(t: SceneTracer, text: string): Frame<Scene>[] {
    const m = /^\s*([a-z]+)\s*(?:>|\s)\s*([a-z]+)(?:\s+(.*))?$/i.exec(text ?? '');
    if (!m) throw new InputError('Write a message like "ann>bob see you at 6".');
    const from = this.user(m[1]);
    const to = this.user(m[2]);
    const body = (m[3] ?? '').trim() || 'hi';
    if (from === to) throw new InputError('Sender and receiver must be different people.');
    if (body.length > 24) throw new InputError('Keep the message to at most 24 characters.');
    const c = this.conn.get(from);
    if (!c) throw new InputError(`${from} is offline – connect ${from} first.`);
    if (!c.alive) throw new InputError(`${from} has no signal – connect ${from} again first.`);
    if (this.messages.length >= MAX_MESSAGES)
      throw new InputError(`This demo keeps at most ${MAX_MESSAGES} messages.`);
    const s = this.sname(c.server);
    const msg: ChatMessage = { id: this.messages.length + 1, from, to, text: body, status: 'sent' };

    this.marks = { [from]: 'active', [s]: 'active' };
    this.flying = [{ id: `m${msg.id}`, from, to: s, label: `#${msg.id}`, at: 0.6 }];
    t.snap(
      `${from} sends "${body}" to ${to}. The app pushes it up its WebSocket to chat server ${s} – a connection that stays open, so the server can also push messages down to ${from} at any time.`,
      0,
      { message: msg.id, from, to, server: s },
    );
    this.messages.push(msg);
    this.focus = msg.id;
    this.marks = { [s]: 'active', store: 'new' };
    this.flying = [
      { id: `m${msg.id}`, from: s, to: 'store', label: `#${msg.id}`, state: 'new', at: 0.7 },
    ];
    t.snap(
      `${s} saves message #${msg.id} in the message store before anything else, so it cannot be lost even if a machine crashes. ${from} now sees one tick: ✓ sent.`,
      1,
      { message: msg.id, status: 'sent' },
    );
    const p = this.presence.get(to)!;
    this.marks = { [s]: 'active', presence: 'compare', [`p:${to}`]: 'compare' };
    this.flying = [
      { id: `q${msg.id}`, from: s, to: 'presence', label: to, state: 'compare', at: 0.7 },
    ];
    t.snap(
      p.online
        ? `Where is ${to}? The presence store says: online, connected to ${this.sname(p.server)} (last heartbeat at ${p.beat} s).`
        : `Where is ${to}? The presence store says: offline (last seen at ${p.seen} s).`,
      2,
      { receiver: to, presence: p.online ? `online on ${this.sname(p.server)}` : 'offline' },
    );
    if (!p.online) {
      this.marks = { [to]: 'muted', store: 'frontier' };
      this.flying = [];
      t.snap(
        `${to} is offline, so the message waits in ${to}’s inbox in the message store (a push notification can tell the phone). It is delivered as soon as ${to} connects.`,
        5,
        { waiting: this.messages.filter((x) => x.status === 'sent').length },
      );
      this.marks = {};
      return t.finish(`Message #${msg.id} is stored: ✓ sent, not yet delivered.`, 5, {
        status: 'sent',
      });
    }
    const target = this.sname(p.server);
    if (target !== s) {
      this.marks = { [s]: 'active', [target]: 'active' };
      this.flying = [{ id: `m${msg.id}`, from: s, to: target, label: `#${msg.id}`, at: 0.6 }];
      t.snap(
        `${to} is connected to another server, so ${s} forwards the message to ${target} (in big systems through a message queue between the servers).`,
        3,
        { from: s, to: target },
      );
    }
    this.marks = { [target]: 'active', [to]: 'active' };
    this.flying = [{ id: `m${msg.id}`, from: target, to, label: `#${msg.id}`, at: 0.6 }];
    t.snap(`${target} pushes the message down ${to}’s open WebSocket – no polling needed.`, 3, {
      server: target,
      receiver: to,
    });
    if (!this.live(to)) {
      this.marks = { [to]: 'removed', store: 'frontier' };
      this.flying = [];
      t.snap(
        `No acknowledgement comes back: ${to}’s phone lost its signal, but the server has not noticed yet (the heartbeat timeout has not passed). The message stays ✓ sent in the inbox and is delivered when ${to} connects again.`,
        5,
        { status: 'sent' },
      );
      this.marks = {};
      return t.finish(`Message #${msg.id} is stored: ✓ sent, not yet delivered.`, 5, {
        status: 'sent',
      });
    }
    msg.status = 'delivered';
    this.marks = { [to]: 'found', [from]: 'found' };
    this.flying = [
      { id: `a${msg.id}`, from: to, to: target, label: '✓✓', state: 'found', at: 0.5 },
    ];
    t.snap(
      `${to}’s app confirms it got the message. The receipt travels back the same way to ${from}, whose message now shows ✓✓ delivered.`,
      4,
      { status: 'delivered' },
    );
    this.flying = [];
    this.marks = {};
    return t.finish(
      `Message #${msg.id} delivered: ${from} → ${s}${target !== s ? ` → ${target}` : ''} → ${to}. It turns into "read" when ${to} opens the chat.`,
      4,
      { status: 'delivered', hops: target !== s ? 3 : 2 },
    );
  }

  private connect(t: SceneTracer, user: string): Frame<Scene>[] {
    if (this.live(user)) throw new InputError(`${user} is already connected.`);
    const counts = Array.from(
      { length: this.servers },
      (_, s) => [...this.conn.entries()].filter(([u, c]) => u !== user && c.server === s).length,
    );
    const s = counts.indexOf(Math.min(...counts));
    const name = this.sname(s);
    const again = this.conn.has(user);
    this.conn.set(user, { server: s, alive: true });
    this.marks = { [user]: 'new', [name]: 'active' };
    t.snap(
      `${user} opens the app${again ? ' again (the old, dead connection is thrown away)' : ''}. A WebSocket is opened to the least busy chat server: ${counts.map((n, i) => `${this.sname(i)} ${n}`).join(', ')} → ${name}.`,
      0,
      { user, server: name },
    );
    const p = this.presence.get(user)!;
    p.online = true;
    p.server = s;
    p.beat = this.now;
    this.marks = { [name]: 'active', presence: 'new', [`p:${user}`]: 'new' };
    this.flying = [
      { id: `p-${user}`, from: name, to: 'presence', label: user, state: 'new', at: 0.7 },
    ];
    t.snap(
      `${name} writes to the presence store: ${user} is online on ${name}, last heartbeat at ${this.now} s. Other servers now know where to send ${user}’s messages.`,
      1,
      { presence: `online on ${name}` },
    );
    const waiting = this.messages.filter((m) => m.to === user && m.status === 'sent');
    this.flying = [];
    if (!waiting.length) {
      this.marks = {};
      return t.finish(`${user} is online on ${name}; nothing was waiting in the inbox.`, 2, {
        delivered: 0,
      });
    }
    this.marks = { [name]: 'active', store: 'frontier' };
    this.flying = [
      {
        id: `f-${user}`,
        from: 'store',
        to: name,
        label: `${waiting.length}`,
        state: 'frontier',
        at: 0.5,
      },
    ];
    t.snap(
      `${plural(waiting.length, 'message')} waited in ${user}’s inbox (${waiting.map((m) => `#${m.id} from ${m.from}`).join(', ')}). ${name} fetches ${waiting.length === 1 ? 'it' : 'them'}.`,
      2,
      { waiting: waiting.length },
    );
    for (const m of waiting) m.status = 'delivered';
    const senders = [...new Set(waiting.map((m) => m.from))];
    this.marks = {
      [user]: 'found',
      ...Object.fromEntries(senders.map((u) => [u, 'found' as const])),
    };
    this.flying = [
      {
        id: `f-${user}`,
        from: name,
        to: user,
        label: `${waiting.length}`,
        state: 'found',
        at: 0.6,
      },
    ];
    t.snap(
      `${waiting.length === 1 ? 'It is' : 'They are'} pushed down the new socket and acknowledged; ${senders.join(', ')} now ${senders.length === 1 ? 'sees' : 'see'} ✓✓ delivered${senders.some((u) => !this.live(u)) ? ' (anyone offline sees it next time they open the app)' : ''}.`,
      3,
      { delivered: waiting.length },
    );
    this.flying = [];
    this.marks = {};
    return t.finish(
      `${user} is online on ${name} and got ${plural(waiting.length, 'stored message')}. Nothing was lost while ${user} was away.`,
      3,
      { delivered: waiting.length },
    );
  }

  private disconnect(t: SceneTracer, user: string): Frame<Scene>[] {
    const c = this.conn.get(user);
    if (!c) throw new InputError(`${user} is not connected.`);
    if (!c.alive)
      throw new InputError(`${user} has no signal, so the app cannot say goodbye – try "Tick".`);
    const name = this.sname(c.server);
    this.conn.delete(user);
    this.marks = { [user]: 'muted', [name]: 'active' };
    t.snap(
      `${user} closes the app. The app says goodbye on the WebSocket, so ${name} knows at once that ${user} has left.`,
      0,
      { user },
    );
    const p = this.presence.get(user)!;
    p.online = false;
    p.server = -1;
    p.seen = this.now;
    this.marks = { presence: 'new', [`p:${user}`]: 'new' };
    t.snap(
      `The presence store now says: ${user} offline, last seen at ${this.now} s. New messages for ${user} will wait in the inbox.`,
      1,
      { presence: 'offline' },
    );
    this.marks = {};
    return t.finish(`${user} is offline (a clean goodbye – no waiting for a timeout).`, 1);
  }

  private drop(t: SceneTracer, user: string): Frame<Scene>[] {
    const c = this.live(user);
    if (!c) throw new InputError(`${user} is not connected, so there is no signal to lose.`);
    c.alive = false;
    this.marks = { [user]: 'removed' };
    t.snap(`${user}’s phone goes into a tunnel: the connection dies without a goodbye.`, 0, {
      user,
    });
    this.marks = { [`p:${user}`]: 'compare' };
    t.snap(
      `${this.sname(c.server)} cannot tell a quiet user from a lost one, so the presence store still says ${user} is online. Messages sent now will not be acknowledged.`,
      1,
      { presence: 'online (stale)' },
    );
    this.marks = {};
    return t.finish(
      `Only the missing heartbeats will give it away: ${user} is shown offline once no heartbeat has arrived for ${this.timeout} s (use Tick).`,
      2,
      { timeout: this.timeout },
    );
  }

  private tick(t: SceneTracer): Frame<Scene>[] {
    this.now += BEAT;
    const beating = CHAT_USERS.filter((u) => this.live(u));
    for (const u of beating) this.presence.get(u)!.beat = this.now;
    this.flying = beating.map((u) => ({
      id: `hb-${u}`,
      from: u,
      to: this.sname(this.conn.get(u)!.server),
      label: '♥',
      state: 'sorted',
      at: 0.6,
    }));
    this.marks = Object.fromEntries(beating.map((u) => [`p:${u}`, 'new' as const]));
    t.snap(
      `${BEAT} s pass; the time is now ${this.now} s. ${beating.length ? `Every open app sends a small heartbeat ("still here"): ${beating.join(', ')} → last heartbeat = ${this.now} s.` : 'No app is open, so no heartbeats arrive.'}`,
      1,
      { time: this.now, heartbeats: beating.length },
    );
    this.flying = [];
    const late = CHAT_USERS.filter((u) => {
      const p = this.presence.get(u)!;
      return p.online && !this.live(u);
    });
    const gone = late.filter((u) => this.now - this.presence.get(u)!.beat >= this.timeout);
    if (late.length) {
      this.marks = Object.fromEntries(
        late.map((u) => [`p:${u}`, gone.includes(u) ? ('removed' as const) : ('compare' as const)]),
      );
      t.snap(
        late
          .map((u) => {
            const p = this.presence.get(u)!;
            const quiet = this.now - p.beat;
            return quiet >= this.timeout
              ? `${u}: no heartbeat for ${this.now} − ${p.beat} = ${quiet} s ≥ ${this.timeout} s → offline.`
              : `${u}: quiet for ${quiet} s, still below the ${this.timeout} s timeout – still shown online.`;
          })
          .join(' '),
        2,
        { time: this.now, 'timed out': gone.length },
      );
      for (const u of gone) {
        const p = this.presence.get(u)!;
        p.online = false;
        p.seen = p.beat;
        p.server = -1;
        this.conn.delete(u);
      }
    }
    this.marks = {};
    return t.finish(
      gone.length
        ? `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} now shown offline, last seen at the last heartbeat. New messages wait in the inbox.`
        : `Time ${this.now} s: everybody’s presence is up to date.`,
      2,
      { time: this.now, online: CHAT_USERS.filter((u) => this.presence.get(u)!.online).length },
    );
  }

  private read(t: SceneTracer, user: string): Frame<Scene>[] {
    const c = this.live(user);
    if (!c) throw new InputError(`${user} must be online to read messages.`);
    const unread = this.messages.filter((m) => m.to === user && m.status === 'delivered');
    if (!unread.length) throw new InputError(`${user} has no delivered messages left to read.`);
    const name = this.sname(c.server);
    this.marks = { [user]: 'active' };
    t.snap(
      `${user} opens the chat and sees ${plural(unread.length, 'new message')}: ${unread.map((m) => `"${m.text}" from ${m.from}`).join(', ')}.`,
      0,
      { unread: unread.length },
    );
    for (const m of unread) m.status = 'read';
    const senders = [...new Set(unread.map((m) => m.from))];
    this.marks = Object.fromEntries(senders.map((u) => [u, 'found' as const]));
    this.flying = [
      { id: `r-${user}`, from: user, to: name, label: 'read', state: 'found', at: 0.6 },
    ];
    t.snap(
      `A read receipt goes from ${user} through ${name} back to ${senders.join(', ')}: ✓✓ read. The message store records it, so it survives a restart.`,
      2,
      { read: unread.length },
    );
    this.flying = [];
    this.marks = {};
    return t.finish(`${plural(unread.length, 'message')} marked as read.`, 1, {
      read: unread.length,
    });
  }
}

export const CHAT_SYSTEM: StructureScenario = {
  kind: 'structure',
  topicId: 'chat-system',
  legend: [
    { state: 'active', label: 'Message on its way / busy machine' },
    { state: 'compare', label: 'Presence lookup' },
    { state: 'frontier', label: 'Waiting in the inbox (✓ sent)' },
    { state: 'found', label: 'Delivered or read (✓✓)' },
    { state: 'removed', label: 'Connection lost / timed out' },
    { state: 'muted', label: 'Offline' },
  ],
  fields: [
    { id: 'servers', label: 'Chat servers', kind: 'number', default: '2', min: 2, max: 3 },
    {
      id: 'timeout',
      label: 'Heartbeat timeout (s)',
      kind: 'number',
      default: '30',
      min: 10,
      max: 60,
    },
  ],
  help: 'Users: ann, bob, cat and dan. Send with "ann>bob text". Lose signal drops a phone without a goodbye; Tick lets 10 seconds pass with heartbeats.',
  ops: [
    { id: 'send', label: 'Send', needsValue: true },
    { id: 'connect', label: 'Connect', needsValue: true },
    { id: 'disconnect', label: 'Disconnect', needsValue: true },
    { id: 'drop', label: 'Lose signal', needsValue: true },
    { id: 'read', label: 'Open chat', needsValue: true },
    { id: 'tick', label: 'Tick 10 s' },
  ],
  valueLabel: 'Message or user',
  valuePlaceholder: 'ann>bob see you at 6  or  dan',
  code: {
    send: [
      'sender’s app → its chat server over the open WebSocket',
      'server saves the message; sender sees ✓ (sent)',
      'look up the receiver in the presence store',
      'online: forward to the receiver’s server, which pushes it down the socket',
      'receiver’s app acks → sender sees ✓✓ (delivered)',
      'offline or no ack: keep it in the inbox until the receiver connects',
    ],
    connect: [
      'open a WebSocket to the least busy chat server',
      'presence[user] ← online on that server, last heartbeat ← now',
      'fetch the messages waiting in the inbox',
      'push them; each ack turns ✓ into ✓✓ for its sender',
    ],
    disconnect: [
      'the app closes the socket and says goodbye',
      'presence[user] ← offline, last seen ← now',
    ],
    drop: [
      'the network dies: no goodbye is sent',
      'the server still believes the user is online…',
      '…until no heartbeat has arrived for the timeout',
    ],
    read: [
      'the user opens the chat',
      'every delivered message becomes read',
      'a read receipt goes back to each sender',
    ],
    tick: [
      'time passes 10 s',
      'every open app sends a heartbeat: last heartbeat ← now',
      'no heartbeat for ≥ timeout: presence ← offline',
    ],
  },
  initial: [
    ['connect', 'ann'],
    ['connect', 'bob'],
    ['connect', 'cat'],
    ['send', 'cat>dan are you coming?'],
    ['send', 'ann>bob lunch at 1?'],
  ],
  randomValue: (rand) => {
    const a = randomInt(rand, 0, CHAT_USERS.length - 1);
    const b = (a + randomInt(rand, 1, CHAT_USERS.length - 1)) % CHAT_USERS.length;
    return `${CHAT_USERS[a]}>${CHAT_USERS[b]} ${['hi', 'ok', 'on my way', 'thanks'][randomInt(rand, 0, 3)]}`;
  },
  create: (v) =>
    new ChatMachine(
      parseOneInt(v['servers'], 'the number of chat servers', 2, 3),
      parseOneInt(v['timeout'], 'the heartbeat timeout', 10, 60),
    ),
};
