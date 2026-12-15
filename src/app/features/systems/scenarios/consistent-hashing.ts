import { Machine, StructureScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, graphPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { hash32 } from './hash';

const TONES: readonly VisualState[] = ['visited', 'pivot', 'path', 'compare', 'frontier', 'swap'];
const MAX_SERVERS = 6;
const MAX_KEYS = 16;

interface Spot {
  readonly server: string;
  readonly replica: number;
  readonly at: number;
}

const angle = (text: string): number => hash32(text) % 360;

export class RingMachine implements Machine {
  private servers: string[] = [];
  private keys: string[] = [];
  private spots: Spot[] = [];
  private marks: Record<string, VisualState> = {};

  constructor(private readonly replicas: number) {}

  /** Server responsible for a key: the first spot clockwise from the key's position. */
  owner(key: string): string | undefined {
    const at = angle(key);
    return (this.spots.find((s) => s.at >= at) ?? this.spots[0])?.server;
  }

  assignment(): Record<string, string | undefined> {
    return Object.fromEntries(this.keys.map((k) => [k, this.owner(k)]));
  }

  view(): Scene {
    const point = (deg: number, r: number) => ({
      x: 220 + r * Math.sin((deg * Math.PI) / 180),
      y: 220 - r * Math.cos((deg * Math.PI) / 180),
    });
    const tone = (server: string | undefined): VisualState =>
      server === undefined ? 'muted' : TONES[this.servers.indexOf(server) % TONES.length];
    const spotOf = (key: string) => this.spots.find((s) => s.at >= angle(key)) ?? this.spots[0];
    const ring = this.spots.map((s, i) => ({
      id: `ring${i}`,
      from: `${s.server}#${s.replica}`,
      to: spotId(this.spots[(i + 1) % this.spots.length]),
      directed: true,
    }));
    return {
      chips: [
        { label: 'servers', value: this.servers.length },
        { label: 'keys', value: this.keys.length },
      ],
      panels: [
        graphPanel(
          'hash ring (0° at the top, clockwise)',
          [
            ...this.spots.map((s) => ({
              id: spotId(s),
              ...point(s.at, 190),
              label: s.server,
              sub: `${s.at}°`,
              shape: 'rect' as const,
              state: this.marks[s.server] ?? tone(s.server),
            })),
            ...this.keys.map((k, i) => ({
              id: `key:${k}`,
              // two rings, so keys with similar positions do not cover each other
              ...point(angle(k), i % 2 ? 78 : 122),
              label: k,
              sub: `${angle(k)}°`,
              state: this.marks[`key:${k}`] ?? tone(this.owner(k)),
            })),
          ],
          [
            ...(this.spots.length > 1 ? ring : []),
            ...(this.spots.length
              ? this.keys.map((k) => ({
                  id: `own:${k}`,
                  from: `key:${k}`,
                  to: spotId(spotOf(k)),
                  dashed: true,
                  state: tone(this.owner(k)),
                }))
              : []),
          ],
          17,
        ),
        ...(this.servers.length
          ? [
              matrixPanel(
                'keys per server',
                [this.servers.map((s) => this.keys.filter((k) => this.owner(k) === s).length)],
                (_, c) => TONES[c % TONES.length],
                { cols: this.servers },
              ),
            ]
          : []),
      ],
    };
  }

  op(id: string, text: string): Frame<Scene>[] {
    const names = text.split(/[\s,;]+/).filter(Boolean);
    const bad = names.find((n) => !/^[a-z0-9]{1,4}$/i.test(n));
    if (bad) throw new InputError(`"${bad}": use names of 1–4 letters or digits.`);
    this.marks = {};
    const t = new SceneTracer(() => this.view());
    if (id === 'key') return this.addKeys(t, names);
    if (names.length !== 1) throw new InputError('One server at a time, please.');
    const name = names[0].toUpperCase();
    return id === 'add' ? this.addServer(t, name) : this.removeServer(t, name);
  }

  private addKeys(t: SceneTracer, names: string[]): Frame<Scene>[] {
    const fresh = [...new Set(names.map((n) => n.toLowerCase()))].filter(
      (n) => !this.keys.includes(n),
    );
    if (!fresh.length) throw new InputError('These keys are already on the ring.');
    if (this.keys.length + fresh.length > MAX_KEYS)
      throw new InputError(`Please use at most ${MAX_KEYS} keys.`);
    t.snap('A key is hashed to a position on the ring; the next server clockwise stores it.', 0);
    for (const k of fresh) {
      this.keys = [...this.keys, k];
      this.marks = { [`key:${k}`]: 'new' };
      const owner = this.owner(k);
      t.snap(
        owner
          ? `hash("${k}") mod 360 = ${angle(k)}°. Walking clockwise, the first server is ${owner}.`
          : `hash("${k}") mod 360 = ${angle(k)}°, but there is no server yet.`,
        owner ? 2 : 1,
        { key: k, position: angle(k), server: owner ?? '–' },
      );
    }
    this.marks = {};
    return t.finish(`${plural(this.keys.length, 'key')} on the ring.`, 2, {
      keys: this.keys.length,
    });
  }

  private addServer(t: SceneTracer, name: string): Frame<Scene>[] {
    if (this.servers.includes(name)) throw new InputError(`${name} is already on the ring.`);
    if (this.servers.length >= MAX_SERVERS)
      throw new InputError(`Please use at most ${MAX_SERVERS} servers.`);
    const before = this.assignment();
    const n = this.servers.length;
    t.snap(
      `Server ${name} joins. With "hash mod number of servers" almost every key would move to another machine; on a ring only the keys just before the new server do.`,
      0,
    );
    this.servers = [...this.servers, name];
    const placed: Spot[] = [];
    for (let r = 0; r < this.replicas; r++) {
      let at = angle(`${name}#${r}`);
      while (this.spots.some((s) => s.at === at) || placed.some((s) => s.at === at))
        at = (at + 1) % 360;
      placed.push({ server: name, replica: r, at });
    }
    this.spots = [...this.spots, ...placed].sort((a, b) => a.at - b.at);
    this.marks = { [name]: 'new' };
    const moved = this.keys.filter((k) => this.owner(k) !== before[k]);
    moved.forEach((k) => (this.marks[`key:${k}`] = 'swap'));
    t.snap(
      `${name} takes ${this.replicas === 1 ? 'the position' : 'the positions'} ${placed.map((p) => `${p.at}°`).join(', ')}. ${moved.length ? `It takes over ${moved.join(', ')}` : 'No key has to move'}; all other keys stay where they are.`,
      2,
      { server: name, moved: moved.length },
    );
    const naive = this.keys.filter((k) => n && hash32(k) % n !== hash32(k) % (n + 1)).length;
    this.marks = {};
    return t.finish(
      `${plural(moved.length, 'key')} of ${this.keys.length} moved.${n ? ` With hash mod ${n} → mod ${n + 1} it would have been ${naive}.` : ''}`,
      3,
      { moved: moved.length, 'with mod': naive },
    );
  }

  private removeServer(t: SceneTracer, name: string): Frame<Scene>[] {
    if (!this.servers.includes(name)) throw new InputError(`There is no server ${name}.`);
    const mine = this.keys.filter((k) => this.owner(k) === name);
    this.marks = {
      [name]: 'removed',
      ...Object.fromEntries(mine.map((k) => [`key:${k}`, 'swap'])),
    };
    t.snap(
      `${name} goes offline. Only its own keys (${mine.join(', ') || 'none'}) need a new home.`,
      0,
      { server: name, affected: mine.length },
    );
    this.servers = this.servers.filter((s) => s !== name);
    this.spots = this.spots.filter((s) => s.server !== name);
    this.marks = Object.fromEntries(mine.map((k) => [`key:${k}`, 'swap']));
    t.snap(
      this.servers.length
        ? `They simply slide on clockwise to the next server: ${mine.map((k) => `${k} → ${this.owner(k)}`).join(', ') || 'nothing to do'}.`
        : 'That was the last server: the keys have no home now.',
      2,
    );
    this.marks = {};
    return t.finish(
      `${plural(mine.length, 'key')} moved, the other ${this.keys.length - mine.length} were not touched.`,
      3,
      { moved: mine.length },
    );
  }
}

const spotId = (s: Spot): string => `${s.server}#${s.replica}`;

export const CONSISTENT_HASHING: StructureScenario = {
  kind: 'structure',
  topicId: 'consistent-hashing',
  legend: [
    { state: 'new', label: 'Just added' },
    { state: 'swap', label: 'Key that moves' },
    { state: 'removed', label: 'Leaving server' },
    { state: 'visited', label: 'Each colour = one server' },
  ],
  fields: [
    { id: 'replicas', label: 'Spots per server', kind: 'number', default: '1', min: 1, max: 4 },
  ],
  help: 'Boxes are servers, circles are keys. More spots per server ("virtual nodes") spread the keys more evenly.',
  ops: [
    { id: 'key', label: 'Add keys', needsValue: true },
    { id: 'add', label: 'Add server', needsValue: true },
    { id: 'remove', label: 'Remove server', needsValue: true },
  ],
  valueLabel: 'Key(s) or server name',
  valuePlaceholder: 'user, cart  or  S9',
  code: {
    key: [
      'position ← hash(key) mod 360',
      '  no server: nowhere to store it',
      'owner ← first server clockwise',
    ],
    add: [
      'a new server joins',
      'for each virtual node r: place it at hash(server # r) mod 360',
      'keys between the previous spot and the new one move to it',
      'every other key stays',
    ],
    remove: [
      'a server leaves',
      'remove its spots from the ring',
      'its keys move to the next server clockwise',
      'every other key stays',
    ],
  },
  initial: [
    ['add', 'S2'],
    ['add', 'S3'],
    ['add', 'S8'],
    ['key', 'ann, dan, fox, ida, ned, ray, sue, yan, bea, ike'],
    ['add', 'S1'],
  ],
  randomValue: (rand) =>
    Array.from({ length: 3 }, () => 'abcdefghijklmnop'[randomInt(rand, 0, 15)]).join(''),
  create: (v) => new RingMachine(parseOneInt(v['replicas'], 'spots per server', 1, 4)),
};
