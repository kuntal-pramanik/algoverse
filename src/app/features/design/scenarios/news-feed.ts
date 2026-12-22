import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  ScenePanel,
  SceneTracer,
  cellsPanel,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';
import { Link, Message, clusterPanel, onCircle } from './cluster';

export type FeedMode = 'push' | 'pull' | 'hybrid';
const LETTERS = 'ABCDEFGHI';
const MAX_EVENTS = 12;
const SHOWN = 5;

const CODE: Record<FeedMode, readonly string[]> = {
  push: [
    'post(u): save the post in u’s post list',
    'push: write the post id into the feed cache of every follower of u',
    'read(v): the feed is ready – read v’s feed cache',
    'show the newest posts first',
  ],
  pull: [
    'post(u): save the post in u’s post list',
    'pull: nothing more to do when posting',
    'read(v): read the post list of everyone v follows',
    'merge them, newest first',
  ],
  hybrid: [
    'post(u): save the post in u’s post list',
    'fewer than T followers: push to their feed caches; a celebrity skips this',
    'read(v): read v’s feed cache plus the post lists of the celebrities v follows',
    'merge them, newest first',
  ],
};

const INTRO: Record<FeedMode, string> = {
  push: 'Fan-out on write (push): when someone posts, the post is copied at once into the ready-made feed of every follower. Reading is then a single cheap lookup – but a post by someone with many followers means many writes.',
  pull: 'Fan-out on read (pull): a post is only saved once. When someone opens the app, the feed is built on the spot from the posts of everyone they follow. Posting is cheap, but every read does a lot of work.',
  hybrid:
    'Hybrid: ordinary users push their posts to their followers, but celebrities (at least T followers) do not – their posts are pulled when a follower reads. This avoids millions of writes for one celebrity post while keeping most reads cheap.',
};

export interface FeedEvent {
  readonly user: number;
  readonly kind: 'post' | 'read';
}

export interface FeedNetwork {
  readonly n: number;
  /** follows[u] = the users u follows. */
  readonly follows: readonly (readonly number[])[];
}

export interface FeedStep {
  readonly event: FeedEvent;
  readonly post?: string;
  /** Users whose feed cache got the post (push). */
  readonly pushedTo: readonly number[];
  /** Users whose post lists were read (pull). */
  readonly pulledFrom: readonly number[];
  readonly writes: number;
  readonly reads: number;
  /** The feed shown to the reader, newest first. */
  readonly feed: readonly string[];
  /** Feed caches after the step. */
  readonly caches: readonly (readonly string[])[];
  readonly postLists: readonly (readonly string[])[];
}

export const followersOf = (net: FeedNetwork, u: number): number[] =>
  Array.from({ length: net.n }, (_, v) => v).filter((v) => net.follows[v].includes(u));

/** A small network: everybody follows A (the celebrity), plus one or two others. */
export function makeNetwork(n: number, seed: number): FeedNetwork {
  const rand = seededRandom(seed);
  const follows: number[][] = Array.from({ length: n }, () => []);
  for (let u = 1; u < n; u++) {
    follows[u].push(0);
    const others = Array.from({ length: n }, (_, v) => v).filter((v) => v !== 0 && v !== u);
    const want = randomInt(rand, 1, 2);
    for (let k = 0; k < want && others.length; k++) {
      const pick = others.splice(randomInt(rand, 0, others.length - 1), 1)[0];
      follows[u].push(pick);
    }
    follows[u].sort((a, b) => a - b);
  }
  follows[0].push(randomInt(rand, 1, n - 1));
  return { n, follows };
}

/** Plays the events with one strategy; every step records its work and the resulting feeds. */
export function simulate(
  net: FeedNetwork,
  events: readonly FeedEvent[],
  mode: FeedMode,
  threshold: number,
): FeedStep[] {
  const time = new Map<string, number>();
  const postLists: string[][] = Array.from({ length: net.n }, () => []);
  const caches: string[][] = Array.from({ length: net.n }, () => []);
  const counts = Array.from({ length: net.n }, () => 0);
  const celebrity = (u: number) =>
    mode === 'pull' || (mode === 'hybrid' && followersOf(net, u).length >= threshold);
  const newest = (ids: Iterable<string>) => [...ids].sort((a, b) => time.get(b)! - time.get(a)!);
  return events.map((event, at) => {
    const u = event.user;
    if (event.kind === 'post') {
      const id = `${LETTERS[u]}${++counts[u]}`;
      time.set(id, at);
      postLists[u].unshift(id);
      const pushedTo = celebrity(u) ? [] : followersOf(net, u);
      for (const f of pushedTo) caches[f].unshift(id);
      return {
        event,
        post: id,
        pushedTo,
        pulledFrom: [],
        writes: 1 + pushedTo.length,
        reads: 0,
        feed: [],
        caches: caches.map((c) => [...c]),
        postLists: postLists.map((p) => [...p]),
      };
    }
    const pulledFrom = mode === 'push' ? [] : net.follows[u].filter((f) => celebrity(f));
    const usesCache = mode !== 'pull';
    const feed = newest(
      new Set([...(usesCache ? caches[u] : []), ...pulledFrom.flatMap((f) => postLists[f])]),
    );
    return {
      event,
      pushedTo: [],
      pulledFrom,
      writes: 0,
      reads: (usesCache ? 1 : 0) + pulledFrom.length,
      feed,
      caches: caches.map((c) => [...c]),
      postLists: postLists.map((p) => [...p]),
    };
  });
}

function parseEvents(text: string | undefined, n: number): FeedEvent[] {
  const items = parseText(text, 'events', 200)
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.length) throw new InputError('Type some events, e.g. "B posts, C reads".');
  if (items.length > MAX_EVENTS)
    throw new InputError(
      `Please use at most ${MAX_EVENTS} events so the animation stays readable.`,
    );
  return items.map((item) => {
    const m = /^([a-z])\s+(posts?|reads?)$/i.exec(item);
    if (!m)
      throw new InputError(`"${item}" is not an event; write it like "B posts" or "C reads".`);
    const user = LETTERS.indexOf(m[1].toUpperCase());
    if (user < 0 || user >= n)
      throw new InputError(
        `There is no user ${m[1].toUpperCase()}: the users are A–${LETTERS[n - 1]}.`,
      );
    return { user, kind: m[2].toLowerCase().startsWith('post') ? 'post' : 'read' };
  });
}

export const NEWS_FEED: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'news-feed',
  legend: [
    { state: 'active', label: 'Posting or reading user' },
    { state: 'new', label: 'Post copied into a feed cache' },
    { state: 'swap', label: 'Post list read at read time' },
    { state: 'pivot', label: 'Celebrity (pulled, not pushed)' },
    { state: 'found', label: 'Feed shown to the reader' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Strategy',
      kind: 'choice',
      default: 'push',
      options: [
        { id: 'push', label: 'Push (fan-out on write)' },
        { id: 'pull', label: 'Pull (fan-out on read)' },
        { id: 'hybrid', label: 'Hybrid' },
      ],
    },
    {
      id: 'events',
      label: 'Events (in order)',
      kind: 'text',
      default: 'B posts, A posts, C reads, D posts, A posts, B reads, E reads',
    },
    {
      id: 'users',
      label: 'Users (A is the celebrity)',
      kind: 'number',
      default: '7',
      min: 4,
      max: 9,
    },
    {
      id: 'threshold',
      label: 'Hybrid: celebrity from T followers',
      kind: 'number',
      default: '4',
      min: 2,
      max: 8,
    },
    {
      id: 'seed',
      label: 'Seed (who follows whom)',
      kind: 'number',
      default: '5',
      min: 1,
      max: 9999,
    },
  ],
  examples: [
    {
      label: 'The celebrity posts a lot',
      values: {
        mode: 'hybrid',
        events: 'A posts, A posts, B posts, A posts, C reads, D reads, A posts, E reads',
      },
    },
    {
      label: 'Many readers (pull)',
      values: {
        mode: 'pull',
        events: 'C posts, B reads, D reads, E reads, F reads, G reads, B reads',
      },
    },
  ],
  help: 'Everybody follows A, the celebrity; every other user also follows one or two people. Arrows show where posts flow: from an author to a follower.',
  code: (v) => CODE[feedMode(v['mode'])],
  random: (rand, v) => {
    const n = randomInt(rand, 4, 9);
    return {
      ...v,
      users: String(n),
      seed: String(randomInt(rand, 1, 9999)),
      threshold: String(randomInt(rand, 2, Math.min(8, n - 1))),
      events: Array.from(
        { length: randomInt(rand, 4, 10) },
        () => `${LETTERS[randomInt(rand, 0, n - 1)]} ${rand() < 0.5 ? 'posts' : 'reads'}`,
      ).join(', '),
    };
  },
  run: (v) => {
    const mode = feedMode(v['mode']);
    const n = parseOneInt(v['users'], 'the number of users', 4, 9);
    const threshold = parseOneInt(v['threshold'], 'the celebrity threshold', 2, 8);
    const net = makeNetwork(n, parseOneInt(v['seed'], 'the seed', 1, 9999));
    const events = parseEvents(v['events'], n);
    const steps = simulate(net, events, mode, threshold);
    const name = (u: number) => LETTERS[u];
    const followers = Array.from({ length: n }, (_, u) => followersOf(net, u));
    const celeb = (u: number) => mode === 'hybrid' && followers[u].length >= threshold;

    let at = -1;
    let flying: Message[] = [];
    let writes = 0;
    let reads = 0;
    const work: number[] = [];
    const spots = onCircle(n, 0, 0, 150);
    const t = new SceneTracer(() => {
      const step = at >= 0 ? steps[at] : undefined;
      const actor = step?.event.user ?? -1;
      const tone = (u: number): VisualState | undefined =>
        u === actor
          ? 'active'
          : step?.pushedTo.includes(u)
            ? 'new'
            : step?.pulledFrom.includes(u)
              ? 'swap'
              : celeb(u)
                ? 'pivot'
                : undefined;
      const caches = step?.caches ?? net.follows.map(() => []);
      const postLists = step?.postLists ?? net.follows.map(() => []);
      const links: Link[] = [];
      for (let u = 0; u < n; u++)
        for (const f of net.follows[u])
          links.push({
            from: name(f),
            to: name(u),
            directed: true,
            curve: net.follows[f].includes(u) ? 14 : 0,
            state:
              step && f === actor && step.pushedTo.includes(u)
                ? 'active'
                : step && u === actor && step.pulledFrom.includes(f)
                  ? 'active'
                  : 'muted',
          });
      const panels: ScenePanel[] = [
        clusterPanel(
          'who follows whom (arrows: author → follower)',
          Array.from({ length: n }, (_, u) => ({
            id: name(u),
            ...spots[u],
            label: name(u),
            round: true,
            sub: plural(followers[u].length, 'follower'),
            badge: celeb(u) ? 'celebrity' : undefined,
            state: tone(u),
          })),
          links,
          flying,
          22,
        ),
        matrixPanel(
          mode === 'pull'
            ? 'post lists (newest first) – no feed caches'
            : 'feed caches (newest first)',
          Array.from({ length: n }, (_, u) => [
            (mode === 'pull' ? postLists[u] : caches[u]).slice(0, SHOWN).join(' ') || '–',
          ]),
          (r) =>
            step?.event.kind === 'post' && step.pushedTo.includes(r)
              ? 'new'
              : r === actor
                ? 'active'
                : undefined,
          {
            rows: Array.from({ length: n }, (_, u) => name(u)),
            cols: [mode === 'pull' ? 'posts' : 'feed'],
          },
        ),
      ];
      if (step?.event.kind === 'read')
        panels.push(
          cellsPanel(
            `${name(actor)}’s feed (newest first)`,
            step.feed.length ? step.feed.slice(0, SHOWN) : ['empty'],
            Object.fromEntries(step.feed.slice(0, SHOWN).map((_, i) => [i, 'found' as const])),
          ),
        );
      if (work.length)
        panels.push({
          kind: 'bars',
          label: 'work per event (reads + writes)',
          bars: work.map((w, i) => ({
            id: i,
            value: w,
            caption: `${name(steps[i].event.user)} ${steps[i].event.kind}`,
            state: i === at ? 'active' : steps[i].event.kind === 'post' ? 'new' : 'swap',
          })),
        });
      return {
        chips: [
          { label: 'writes', value: writes },
          { label: 'reads', value: reads },
          { label: 'events', value: `${Math.max(0, at + 1)}/${steps.length}` },
        ],
        panels,
      };
    });

    t.snap(
      `Goal: show each user the newest posts of the people they follow, quickly, without the servers drowning in work. ${INTRO[mode]}`,
      -1,
      { users: n, events: events.length, [`followers of A`]: followers[0].length },
    );
    steps.forEach((step, i) => {
      at = i;
      const u = step.event.user;
      writes += step.writes;
      reads += step.reads;
      work.push(step.writes + step.reads);
      if (step.event.kind === 'post') {
        flying = step.pushedTo.map((f) => ({
          id: `${i}-${f}`,
          from: name(u),
          to: name(f),
          label: step.post!,
          state: 'new',
          at: 0.6,
        }));
        const fs = followers[u].length;
        const why =
          mode === 'pull'
            ? `With pull nothing else happens now: 1 write in total. The work moves to the readers.`
            : step.pushedTo.length
              ? `${name(u)} has ${plural(fs, 'follower')}, so the post id is copied into ${step.pushedTo.length === 1 ? 'that feed cache' : `${step.pushedTo.length} feed caches`} (${step.pushedTo.map(name).join(', ')}): 1 + ${step.pushedTo.length} = ${step.writes} writes.`
              : mode === 'hybrid' && fs >= threshold
                ? `${name(u)} is a celebrity (${fs} ≥ ${threshold} followers), so the post is not pushed – followers will pull it when they read. 1 write instead of ${1 + fs}.`
                : `${name(u)} has no followers, so there is nobody to push to: 1 write.`;
        t.snap(
          `${name(u)} posts ${step.post}. It is saved in ${name(u)}’s post list. ${why}`,
          step.pushedTo.length || mode === 'pull' || (mode === 'hybrid' && fs >= threshold) ? 1 : 0,
          {
            event: `${name(u)} posts`,
            post: step.post!,
            writes: step.writes,
            followers: fs,
          },
        );
      } else {
        flying = step.pulledFrom.map((f) => ({
          id: `${i}-${f}`,
          from: name(f),
          to: name(u),
          label: name(f),
          state: 'swap',
          at: 0.6,
        }));
        const shown = step.feed.length ? step.feed.slice(0, SHOWN).join(', ') : 'nothing yet';
        const why =
          mode === 'push'
            ? `The feed cache is ready: 1 read.`
            : mode === 'pull'
              ? `${name(u)} follows ${step.pulledFrom.map(name).join(', ')}, so ${plural(step.pulledFrom.length, 'post list')} ${step.pulledFrom.length === 1 ? 'is' : 'are'} read and merged: ${plural(step.reads, 'read')}.`
              : step.pulledFrom.length
                ? `1 read for the feed cache plus ${plural(step.pulledFrom.length, 'celebrity post list')} (${step.pulledFrom.map(name).join(', ')}) = ${plural(step.reads, 'read')}.`
                : `${name(u)} follows no celebrity, so the feed cache is enough: 1 read.`;
        t.snap(
          `${name(u)} opens the app. ${why} The feed shows: ${shown}.`,
          mode === 'push' ? 2 : 3,
          {
            event: `${name(u)} reads`,
            reads: step.reads,
            feed: step.feed.slice(0, SHOWN).join(' ') || '–',
          },
        );
      }
    });
    flying = [];
    const totals = (m: FeedMode) =>
      simulate(net, events, m, threshold).reduce((s, x) => s + x.writes + x.reads, 0);
    const posts = steps.filter((s) => s.event.kind === 'post').length;
    const readsN = steps.length - posts;
    const postWork = steps.filter((s) => s.event.kind === 'post').reduce((s, x) => s + x.writes, 0);
    const readWork = steps.filter((s) => s.event.kind === 'read').reduce((s, x) => s + x.reads, 0);
    return t.finish(
      `Done: ${plural(writes, 'write')} and ${plural(reads, 'read')} in total – ${posts ? `${Math.round((postWork / posts) * 10) / 10} per post` : 'no posts'}, ${readsN ? `${Math.round((readWork / readsN) * 10) / 10} per feed read` : 'no reads'}. The same events cost push ${totals('push')}, pull ${totals('pull')}, hybrid ${totals('hybrid')} operations. Every strategy shows the same feeds; they only differ in when the work is done. With 100 million followers, a single push post would be 100 million writes – that is why big sites pull celebrity posts.`,
      3,
      { writes, reads, push: totals('push'), pull: totals('pull'), hybrid: totals('hybrid') },
    );
  },
};

function feedMode(text: string | undefined): FeedMode {
  return text === 'pull' || text === 'hybrid' ? text : 'push';
}
