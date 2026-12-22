import { FieldValues, Scenario, defaultsOf } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { Frame, MAX_FRAMES } from '../../../shared/player/frame';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { Scene } from '../../../ui/scene-view/scene';
import { ALLOWED, TRANSACTION_ISOLATION } from './transaction-isolation';
import { ALPHA, HYPERLOGLOG, hyperLogLog } from './hyperloglog';
import { BACK_PRESSURE, simulatePressure } from './back-pressure';
import { BoardMachine, DESIGN_BOARD, analyse } from './design-board';
import { CACHING_STRATEGIES } from './caching-strategies';
import { CAP_THEOREM } from './cap-theorem';
import { CDN, roundTrip, serveAll } from './cdn';
import { CHAT_SYSTEM, ChatMachine } from './chat-system';
import { CIRCUIT_BREAKER } from './circuit-breaker';
import { COUNT_MIN_SKETCH, cmsColumn, countMin, parseStream } from './count-min-sketch';
import { CRDT } from './crdt';
import { GEO_INDEX, geohash } from './geohash-quadtree';
import { GOSSIP } from './gossip';
import { INVERTED_INDEX } from './inverted-index';
import { LADDER, VIDEO_STREAMING, stream } from './video-streaming';
import { MESSAGE_QUEUE } from './message-queue';
import { NEWS_FEED, followersOf, makeNetwork, simulate } from './news-feed';
import { PARTITIONED_LOG, PartitionedLogMachine, keyHash } from './partitioned-log';
import { QUERY_PLANNER, plan, treeHeight } from './query-planner';
import { QUEUEING, averageWait, simulateQueue } from './queueing-utilisation';
import { QUORUMS } from './quorums';
import { RAFT, RaftEntry, RaftMachine } from './raft';
import { REPLICATION, ReplicationMachine } from './replication';
import { RIDE_HAILING } from './ride-hailing';
import { SAGA } from './saga';
import { SHARDING } from './sharding';
import { TWO_PHASE_COMMIT } from './two-phase-commit';
import { UNIQUE_IDS } from './unique-ids';
import { URL_SHORTENER, base62 } from './url-shortener';
import { VECTOR_CLOCKS } from './vector-clocks';
import { WRITE_AHEAD_LOG, expected } from './write-ahead-log';
import { LOAD_BALANCER } from './load-balancer';

/** Vars of the summary frame of an algorithm scenario run on its defaults plus `values`. */
function summary(
  s: Scenario,
  values: Record<string, string> = {},
): Readonly<Record<string, unknown>> {
  if (s.kind !== 'algorithm') throw new Error('algorithm expected');
  return s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars ?? {};
}

function checkFrames(name: string, frames: Frame<Scene>[], code: readonly string[]): void {
  expect(frames.length, name).toBeGreaterThan(0);
  expect(frames.length, name).toBeLessThanOrEqual(MAX_FRAMES);
  for (const f of frames) {
    expect(f.note.length, name).toBeGreaterThan(10);
    expect(f.note, name).not.toMatch(/undefined|NaN|\[object/);
    expect(f.line ?? -1, `${name}: ${f.note}`).toBeLessThan(code.length);
    expect(f.state.panels.length, name).toBeGreaterThan(0);
    const labels = f.state.panels.map((p) => p.label);
    expect(new Set(labels).size, name).toBe(labels.length);
    for (const p of f.state.panels) {
      if (p.kind !== 'graph') continue;
      const ids = new Set(p.nodes.map((n) => n.id));
      expect(ids.size, `${name}: node ids`).toBe(p.nodes.length);
      expect(new Set(p.edges.map((e) => e.id)).size, `${name}: edge ids`).toBe(p.edges.length);
      expect(
        p.edges.every((e) => ids.has(e.from) && ids.has(e.to)),
        `${name}: edge ends`,
      ).toBe(true);
      expect(
        p.nodes.every((n) => Number.isFinite(n.x + n.y)),
        `${name}: positions`,
      ).toBe(true);
    }
  }
}

/** Structures of this folder: every operation, run after the opening steps, works or says why not. */
const STRUCTURES = [PARTITIONED_LOG, REPLICATION, RAFT, CHAT_SYSTEM, DESIGN_BOARD];

describe('system design structures', () => {
  it('run every operation after the opening steps, or refuse it with a readable message', () => {
    const values = [
      '',
      '2',
      'S2',
      'leader',
      'x=5',
      'S2 y=7',
      'N3',
      'billing',
      'billing:0',
      'ann:1, bob:2',
      'dan',
      'ann>cat hi',
      '???',
    ];
    for (const s of STRUCTURES) {
      if (s.kind !== 'structure') continue;
      for (const o of s.ops) {
        const m = s.create(defaultsOf(s));
        for (const [id, value] of s.initial) m.op(id, value);
        for (const value of values)
          try {
            checkFrames(`${s.topicId} ${o.id} "${value}"`, m.op(o.id, value), s.code[o.id]);
          } catch (e) {
            expect(e, `${s.topicId} ${o.id} "${value}"`).toBeInstanceOf(InputError);
            expect((e as Error).message.length).toBeGreaterThan(10);
          }
      }
    }
  });
});

const balance = (values: Record<string, string>) =>
  LOAD_BALANCER.run({
    mode: 'rr',
    jobs: '1, 1, 1, 1, 1, 1',
    servers: '3',
    weights: '1, 1, 1',
    down: '0',
    ...values,
  }).at(-1)!.vars!;

describe('system design scenarios', () => {
  it('load balancer: round robin takes turns, weighted follows the weights', () => {
    expect(balance({})['assign']).toBe('123123');
    expect(
      balance({ mode: 'weighted', weights: '3, 1, 1', jobs: '1,1,1,1,1,1,1,1,1,1' })['assign'],
    ).toBe('1213112131');
  });

  it('load balancer: least connections avoids the server with a long request', () => {
    const v = balance({ mode: 'least', jobs: '9, 1, 1, 1, 1, 1', servers: '2' });
    // r1 keeps S1 busy, so everything else goes to S2 (which is free again every second)
    expect(v['assign']).toBe('122222');
    expect(v['peak']).toBe(1);
  });

  it('load balancer: a failed server gets no more requests and its open ones are sent again', () => {
    const v = balance({ jobs: '5, 5, 5, 5, 5, 5', down: '2' });
    expect(String(v['assign']).slice(3)).not.toContain('2');
    expect(v['resent']).toBe(1);
  });

  it('load balancer: rejects weights that do not match the servers', () => {
    expect(() => balance({ mode: 'weighted', weights: '1, 2' })).toThrow(/one weight per server/);
    expect(() => balance({ down: '4' })).toThrow(/no server S4/);
  });
});

describe('building blocks', () => {
  describe('system design scenarios – building blocks', () => {
    describe('caching strategies', () => {
      it('counts hits, misses and database writes for each strategy', () => {
        const aside = summary(CACHING_STRATEGIES, { mode: 'aside' });
        expect([aside['hits'], aside['misses'], aside['database writes']]).toEqual([2, 6, 2]);
        expect([aside['stale'], aside['lost']]).toEqual([1, 0]);
        const through = summary(CACHING_STRATEGIES, { mode: 'through' });
        expect([through['hits'], through['misses'], through['database writes']]).toEqual([3, 5, 2]);
        expect([through['stale'], through['lost']]).toEqual([1, 0]);
        // write-back writes a=5 only when it is evicted, and loses c=8 in the crash
        const back = summary(CACHING_STRATEGIES, { mode: 'back' });
        expect([back['database writes'], back['lost'], back['stale']]).toEqual([1, 1, 2]);
      });

      it('a crash loses dirty write-back entries but nothing under write-through', () => {
        const steps = 'w a=1, w b=2, r a, crash, r a, r b';
        const back = summary(CACHING_STRATEGIES, { mode: 'back', steps });
        expect([back['lost'], back['stale'], back['database writes']]).toEqual([2, 2, 0]);
        const through = summary(CACHING_STRATEGIES, { mode: 'through', steps });
        expect([through['lost'], through['stale'], through['database writes']]).toEqual([0, 0, 2]);
      });

      it('a write-back flush overwrites a newer outside write (a lost update)', () => {
        const v = summary(CACHING_STRATEGIES, {
          mode: 'back',
          steps: 'w a=1, x a=9, r b, r c',
          capacity: '2',
        });
        // a=1 is evicted after x a=9 and overwrites it
        expect(v['lost']).toBe(1);
        expect(v['database writes']).toBe(1);
      });

      it('the cache never holds more than its capacity', () => {
        for (const mode of ['aside', 'through', 'back'])
          for (const f of CACHING_STRATEGIES.kind === 'algorithm'
            ? CACHING_STRATEGIES.run({ ...defaultsOf(CACHING_STRATEGIES), mode, capacity: '1' })
            : []) {
            const cache = f.state.panels.find((p) => p.label.startsWith('cache ('));
            expect(
              cache?.kind === 'cells' && cache.cells.filter((c) => !c.empty).length,
            ).toBeLessThanOrEqual(1);
          }
      });

      it('rejects unknown steps and keys', () => {
        expect(() => summary(CACHING_STRATEGIES, { steps: 'r z' })).toThrow(/keys a to f/);
        expect(() => summary(CACHING_STRATEGIES, { steps: 'read' })).toThrow(InputError);
      });
    });

    describe('CDN', () => {
      it('adds 1 ms of round trip per 100 km', () => {
        expect(roundTrip(16990)).toBe(170);
        expect(roundTrip(300)).toBe(3);
      });

      it('averages 94 ms with edges and 126 ms without on the opening example', () => {
        const on = summary(CDN, { cdn: 'on' });
        expect(on['average (ms)']).toBe(94);
        expect(on['average without CDN (ms)']).toBe(126);
        expect([on['hits'], on['misses']]).toEqual([4, 7]);
        expect(summary(CDN, { cdn: 'off' })['average (ms)']).toBe(126);
      });

      it('a copy is served until its TTL runs out, then fetched again', () => {
        const reqs = Array.from({ length: 6 }, () => ({ city: 'S', file: 'logo' }));
        expect(serveAll(reqs, true, 20).map((s) => s.kind)).toEqual([
          'miss',
          'hit',
          'expired',
          'hit',
          'expired',
          'hit',
        ]);
        expect(serveAll(reqs, true, 600).filter((s) => s.kind === 'hit')).toHaveLength(5);
        expect(serveAll(reqs, false, 600).every((s) => s.ms === 190)).toBe(true);
      });

      it('rejects unknown cities', () => {
        expect(() => summary(CDN, { requests: 'X:logo' })).toThrow(/not a city/);
      });
    });

    describe('message queue', () => {
      it('a crash before the ack causes a duplicate, a poison message ends in the dead-letter queue', () => {
        const v = summary(MESSAGE_QUEUE);
        expect(v['acknowledged']).toBe(5);
        expect(v['dead letters']).toBe(1);
        expect(v['duplicates']).toBe(1);
        // 6 messages + 1 redelivery of the crashed one + 2 retries of the poison one
        expect(v['deliveries']).toBe(9);
      });

      it('without failures every message is delivered exactly once', () => {
        const v = summary(MESSAGE_QUEUE, {
          messages: '8',
          consumers: '3',
          crash: '0',
          poison: '0',
        });
        expect([v['acknowledged'], v['deliveries'], v['duplicates'], v['dead letters']]).toEqual([
          8, 8, 0, 0,
        ]);
      });

      it('max attempts limits the deliveries of a poison message', () => {
        for (const attempts of [1, 2, 4]) {
          const v = summary(MESSAGE_QUEUE, {
            messages: '3',
            crash: '0',
            poison: '1',
            attempts: String(attempts),
          });
          expect(v['deliveries']).toBe(2 + attempts);
          expect(v['dead letters']).toBe(1);
        }
      });

      it('rejects a consumer or message that does not exist', () => {
        expect(() => summary(MESSAGE_QUEUE, { consumers: '1', crash: '2' })).toThrow(
          /no consumer C2/,
        );
        expect(() => summary(MESSAGE_QUEUE, { messages: '3', poison: '5' })).toThrow(
          /no message m5/,
        );
      });
    });

    describe('partitioned log', () => {
      const fresh = () => PARTITIONED_LOG.create({ partitions: '3' }) as PartitionedLogMachine;

      it('sends a key to hash(key) mod P and keeps its order there', () => {
        const m = fresh();
        m.op('produce', 'ann:1, bob:2, ann:3, cat:4, ann:5');
        expect(keyHash('ann')).toBe(317);
        const p = m.partitionOf('ann');
        expect(p).toBe(317 % 3);
        expect(m.partitions[p].filter((r) => r.key === 'ann').map((r) => r.value)).toEqual([
          '1',
          '3',
          '5',
        ]);
        expect(m.partitions.flat()).toHaveLength(5);
      });

      it('every group keeps its own offsets', () => {
        const m = fresh();
        m.op('produce', 'ann:1, bob:2, cat:3');
        m.op('join', 'billing');
        m.op('poll', 'billing');
        m.op('join', 'audit');
        expect(m.offsets('billing')).toEqual([1, 1, 1]);
        expect(m.offsets('audit')).toEqual([0, 0, 0]);
        m.op('rewind', 'billing:0');
        expect(m.offsets('billing')).toEqual([0, 0, 0]);
        expect(m.op('poll', 'billing').at(-1)!.vars!['read']).toBe(3);
      });

      it('gives each partition to one consumer of a group; extra consumers stay idle', () => {
        const m = fresh();
        for (let i = 0; i < 4; i++) m.op('join', 'billing');
        const owned = m.assignment('billing');
        expect(owned.flat().sort()).toEqual([0, 1, 2]);
        expect(owned.filter((x) => x.length === 0)).toHaveLength(1);
        m.op('leave', 'billing');
        expect(m.assignment('billing').every((x) => x.length === 1)).toBe(true);
      });

      it('refuses unknown groups and leaving an empty group', () => {
        const m = fresh();
        expect(() => m.op('poll', 'nobody')).toThrow(InputError);
        m.op('join', 'solo');
        m.op('leave', 'solo');
        expect(() => m.op('leave', 'solo')).toThrow(/no consumers/);
      });
    });

    describe('circuit breaker', () => {
      it('opens after K failures and backs off exponentially', () => {
        const v = summary(CIRCUIT_BREAKER);
        // fails at 3, 4, 5 s; trials at 7 and 11 s fail; trial at 19 s succeeds
        expect(v['calls while down']).toBe(5);
        expect(v['failed fast']).toBe(11);
        expect(v['calls to the service']).toBe(12);
      });

      it('with a capped cool-down it tries more often', () => {
        const v = summary(CIRCUIT_BREAKER, { cooldown: '3', cap: '3' });
        expect(v['calls while down']).toBe(6);
      });

      it('without a breaker every call hits the broken service', () => {
        const v = summary(CIRCUIT_BREAKER, { mode: 'none' });
        expect([v['calls while down'], v['failed fast'], v['waited (s)']]).toEqual([13, 0, '27.0']);
      });

      it('rejects a cap below the cool-down and bad health text', () => {
        expect(() => summary(CIRCUIT_BREAKER, { cooldown: '5', cap: '2' })).toThrow(InputError);
        expect(() => summary(CIRCUIT_BREAKER, { health: 'uuxu' })).toThrow(/"x"/);
      });
    });

    describe('back pressure', () => {
      it('an unbounded buffer grows by A − S every second', () => {
        const r = simulatePressure('unbounded', 5, 3, 6, 10);
        expect(r.waiting).toBe(20);
        expect(r.maxWait).toBe(4);
        expect(r.seconds.map((s) => s.bufferAfterServe.length)).toEqual([
          2, 4, 6, 8, 10, 12, 14, 16, 18, 20,
        ]);
      });

      it('bounded strategies never exceed the capacity; back pressure loses nothing', () => {
        const drop = simulatePressure('drop', 8, 3, 5, 10);
        expect(
          Math.max(...drop.seconds.map((s) => s.bufferAfterArrival.length)),
        ).toBeLessThanOrEqual(5);
        expect(drop.made).toBe(drop.served + drop.dropped + drop.waiting);
        expect(drop.dropped).toBe(48);
        const block = simulatePressure('block', 5, 3, 6, 10);
        expect(block.peak).toBeLessThanOrEqual(6);
        expect(block.dropped).toBe(0);
        expect(block.made).toBe(block.served + block.waiting + block.held);
        expect(block.held).toBe(17);
        expect(block.maxWait).toBe(1);
      });

      it('nothing piles up when the consumer is fast enough', () => {
        const v = summary(BACK_PRESSURE, { arrival: '3', service: '4' });
        expect(v['still in the buffer']).toBe(0);
        expect(v['longest wait (s)']).toBe(0);
      });
    });

    describe('queueing', () => {
      it('serves first come, first served on one server', () => {
        const people = simulateQueue(8, 10, 40, 9);
        people.forEach((p, i) => {
          expect(p.start).toBeGreaterThanOrEqual(p.arrive);
          expect(p.wait).toBeCloseTo(p.start - p.arrive, 9);
          if (i) expect(p.start).toBeGreaterThanOrEqual(people[i - 1].end);
        });
      });

      it('a long run matches ρ / (1 − ρ) × service time, and the wait explodes towards ρ = 1', () => {
        const w5 = averageWait(5, 10, 20_000, 9);
        const w8 = averageWait(8, 10, 20_000, 9);
        const w9 = averageWait(9, 10, 20_000, 9);
        expect(Math.abs(w5 - 6) / 6).toBeLessThan(0.1);
        expect(Math.abs(w8 - 24) / 24).toBeLessThan(0.1);
        expect(w9).toBeGreaterThan(2 * w8);
        expect(w8).toBeGreaterThan(3 * w5);
      });

      it("states Little's law with the formula's numbers", () => {
        const v = summary(QUEUEING);
        expect(v['average wait (formula)']).toBe('24.0 s');
        expect(v['L']).toBe('0.133 × 30.0 = 4.0');
      });
    });
  });
});

describe('data at scale', () => {
  describe('sharding', () => {
    it('splits by range, asks only the overlapping shards and moves few rows when growing', () => {
      const v = summary(SHARDING, {});
      expect(v['placement']).toBe(
        '4:S0 9:S0 15:S4 22:S4 31:S1 38:S1 47:S1 53:S2 64:S2 70:S2 82:S3 95:S3',
      );
      expect(v['query asked']).toBe(2);
      expect(v['moved']).toBe(2);
    });

    it('hash: a range asks every shard, one id asks one, and growing moves most rows', () => {
      const keys = '4, 9, 15, 22, 31, 38, 47, 53, 64, 70, 82, 95';
      const v = summary(SHARDING, { strategy: 'hash', keys });
      expect(v['query asked']).toBe(4);
      const ids = keys.split(', ').map(Number);
      expect(v['moved']).toBe(ids.filter((id) => id % 4 !== id % 5).length);
      expect(String(v['placement'])).toContain('22:S2'); // 22 mod 5 = 2
      expect(summary(SHARDING, { strategy: 'hash', query: '37' })['query asked']).toBe(1);
    });

    it('finds the hot shard and rejects duplicate ids', () => {
      const v = summary(SHARDING, { keys: '80, 81, 82, 83, 84, 85, 10' });
      expect(Number(v['busiest / average'])).toBeCloseTo(6 / (7 / 4), 2);
      expect(() => summary(SHARDING, { keys: '5, 5' })).toThrow(/appears twice/);
      expect(() => summary(SHARDING, { query: '50-20' })).toThrow(/backwards/);
    });
  });

  describe('replication', () => {
    const machine = (mode: string, lags = '1, 3') => {
      const m = REPLICATION.create({ mode, lags }) as ReplicationMachine;
      for (const [id, value] of REPLICATION.initial) m.op(id, value);
      return m;
    };

    it('async: a follower read is stale, and failover loses the write that was not copied', () => {
      const m = machine('async');
      // after write 5, tick, write 8: N2 has v1, N3 nothing yet
      expect(m.valueAt(2)).toBe(0);
      expect(m.valueAt(0)).toBe(8);
      const read = m.op('read', 'N2').at(-1)!.vars!;
      expect(read['stale']).toBe('yes');
      m.op('crash', '');
      expect(m.leader).toBe(1);
      expect(m.lost.map((e) => e.value)).toEqual([8]);
      m.op('restart', '');
      m.op('tick', '');
      // N1 came back, dropped x = 8 and copied the new leader's log
      expect(m.nodes[0].log.map((e) => e.value)).toEqual([5]);
    });

    it('sync: the client waits for every follower and failover loses nothing', () => {
      const m = machine('sync');
      expect(m.time).toBe(7);
      expect(m.nodes.map((_, i) => m.valueAt(i))).toEqual([8, 8, 8]);
      m.op('crash', '');
      expect(m.lost).toEqual([]);
      expect(m.valueAt(m.leader)).toBe(8);
    });

    it("copies arrive after each follower's delay, and bad requests leave it unchanged", () => {
      const m = machine('async', '2, 2');
      // v1 was sent at time 0 and v2 at time 1, each taking 2 ticks
      m.op('tick', '');
      expect(m.valueAt(1)).toBe(5);
      m.op('tick', '');
      expect(m.valueAt(1)).toBe(8);
      expect(() => m.op('read', 'N9')).toThrow(/no replica/);
      expect(() => m.op('restart', '')).toThrow(/already up/);
      m.op('crash', '');
      m.op('crash', '');
      expect(() => m.op('crash', '')).toThrow(/only replica up/);
    });
  });

  describe('quorums', () => {
    it('worst case: the read sees the latest write exactly when R + W > N', () => {
      for (let w = 1; w <= 5; w++)
        for (let r = 1; r <= 5; r++) {
          const v = summary(QUORUMS, { n: '5', w: String(w), r: String(r), pick: 'worst' });
          expect(v['fresh'], `W=${w} R=${r}`).toBe(r + w > 5 ? 'yes' : 'no');
        }
    });

    it('random answers never break the R + W > N guarantee', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const v = summary(QUORUMS, { w: '3', r: '3', pick: 'random', seed: String(seed) });
        expect(v['read']).toBe(35);
      }
    });

    it('writes fail with fewer than W replicas up; read repair fixes the stale ones', () => {
      const down = summary(QUORUMS, { w: '3', r: '2', down: '1, 2, 3' });
      expect(down['writes ok']).toBe(0);
      expect(down['writes failed']).toBe(2);
      expect(summary(QUORUMS, {})['repaired']).toBe(2);
      expect(summary(QUORUMS, { repair: 'off' })['repaired']).toBe(0);
      expect(() => summary(QUORUMS, { w: '6' })).toThrow(/between 1 and 5/);
    });
  });

  describe('cap theorem', () => {
    it('CP refuses on the minority side but never serves stale data or loses writes', () => {
      const three = summary(CAP_THEOREM, { mode: 'cp', replicas: '3' });
      expect(three).toMatchObject({ refused: 2, 'stale reads': 0, 'writes lost': 0, x: 9 });
      const two = summary(CAP_THEOREM, { mode: 'cp', replicas: '2' });
      expect(two).toMatchObject({ refused: 4, 'stale reads': 0, x: 1 });
    });

    it('AP answers everything, reads stale values and loses a write when healing', () => {
      const v = summary(CAP_THEOREM, { mode: 'ap', a: '7', b: '9' });
      expect(v).toMatchObject({ refused: 0, 'stale reads': 2, 'writes lost': 1, x: 9 });
    });

    it('without a partition both modes are consistent and available', () => {
      for (const mode of ['cp', 'ap'])
        expect(summary(CAP_THEOREM, { mode, cut: 'ok' })).toMatchObject({
          refused: 0,
          'stale reads': 0,
          'writes lost': 0,
          x: 9,
        });
    });
  });

  describe('transaction isolation', () => {
    it('lets through exactly the anomalies each level allows', () => {
      for (const anomaly of ['dirty', 'lost', 'nonrepeatable', 'phantom'] as const)
        for (const level of ['ru', 'rc', 'rr', 's'] as const) {
          const v = summary(TRANSACTION_ISOLATION, { anomaly, level });
          expect(v['anomaly'], `${anomaly} at ${level}`).toBe(
            ALLOWED[level].includes(anomaly) ? 'happened' : 'prevented',
          );
        }
    });

    it('lost update: read committed ends at 120, snapshot aborts T2 and the retry reaches 130', () => {
      expect(summary(TRANSACTION_ISOLATION, { anomaly: 'lost', level: 'rc' })['A']).toBe('120');
      const rr = summary(TRANSACTION_ISOLATION, { anomaly: 'lost', level: 'rr', start: '200' });
      expect(rr).toMatchObject({ A: '230', aborted: 1, retried: 'T2′' });
    });

    it('serializable aborts the second booking; snapshot lets both through', () => {
      expect(summary(TRANSACTION_ISOLATION, { anomaly: 'phantom', level: 's' })).toMatchObject({
        aborted: 1,
        retried: 'T2′',
      });
      expect(summary(TRANSACTION_ISOLATION, { anomaly: 'phantom', level: 'rr' })['aborted']).toBe(
        0,
      );
    });
  });

  describe('write-ahead log', () => {
    it('recovers exactly the committed transactions wherever the power fails', () => {
      for (const checkpoint of ['off', 'on'])
        for (let crash = 0; crash <= 9; crash++) {
          const v = summary(WRITE_AHEAD_LOG, { mode: 'wal', crash: String(crash), checkpoint });
          const want = expected(new Set(String(v['committed']).split(', ')));
          expect(v['correct'], `crash ${crash} ${checkpoint}`).toBe('yes');
          expect([v['A'], v['B'], v['C']]).toEqual([want.A, want.B, want.C]);
        }
    });

    it('commit is durable from the log flush on; a checkpoint shortens redo', () => {
      expect(summary(WRITE_AHEAD_LOG, { crash: '2' })['committed']).toBe('none');
      expect(summary(WRITE_AHEAD_LOG, { crash: '3' })['committed']).toBe('T1');
      expect(summary(WRITE_AHEAD_LOG, { crash: '9' })['redone']).toBe(4);
      expect(summary(WRITE_AHEAD_LOG, { crash: '9', checkpoint: 'on' })['redone']).toBe(2);
    });

    it('without a log a crash in the middle leaves the disk damaged', () => {
      expect(summary(WRITE_AHEAD_LOG, { mode: 'none', crash: '3' })).toMatchObject({
        correct: 'no',
        A: 70,
        B: 50,
      });
      expect(summary(WRITE_AHEAD_LOG, { mode: 'none', crash: '6' })).toMatchObject({
        correct: 'no',
        C: 25,
      });
      expect(summary(WRITE_AHEAD_LOG, { mode: 'none', crash: '8' })['correct']).toBe('yes');
    });
  });

  describe('query planner', () => {
    it('works out the tree height and the break-even point', () => {
      expect([treeHeight(100), treeHeight(101), treeHeight(10_000), treeHeight(10_001)]).toEqual([
        1, 2, 2, 3,
      ]);
      // 100,000 rows, 100 per page: 1,000 pages; 4 × (3 + k) < 1,000 ⇔ k ≤ 246
      expect(plan(100_000, 100, 4, 246).pick).toBe('index');
      expect(plan(100_000, 100, 4, 247).pick).toBe('scan');
      expect(plan(100_000, 100, 4, 0).breakEven).toBe(246);
      expect(plan(100, 100, 4, 0).breakEven).toBe(-1);
    });

    it('picks the index for a narrow query and a full scan for a wide one', () => {
      expect(summary(QUERY_PLANNER, {})).toMatchObject({ plan: 'index', 'index cost': '812' });
      expect(summary(QUERY_PLANNER, { query: '100-400' })).toMatchObject({
        plan: 'full scan',
        'scan cost': '1,000',
      });
      expect(() => summary(QUERY_PLANNER, { query: '0-2000' })).toThrow(/1 to 1000/);
    });
  });

  describe('unique ids', () => {
    it('Snowflake ids are unique and a full sequence waits for the next millisecond', () => {
      for (const seqBits of ['1', '2', '3', '12']) {
        const v = summary(UNIQUE_IDS, { method: 'snowflake', machines: '4', ids: '8', seqBits });
        expect(v['clashes'], seqBits).toBe(0);
        expect(v['waits'], seqBits).toBe(4 * (Math.ceil(8 / 2 ** Number(seqBits)) - 1));
      }
    });

    it('counters: local ones clash, a shared one is asked for every id, ranges far less', () => {
      const base = { method: 'counter', machines: '3', ids: '5' };
      expect(summary(UNIQUE_IDS, { ...base, counter: 'local' })).toMatchObject({
        distinct: 5,
        clashes: 10,
      });
      expect(summary(UNIQUE_IDS, { ...base, counter: 'central' })).toMatchObject({
        clashes: 0,
        'counter calls': 15,
      });
      expect(summary(UNIQUE_IDS, { ...base, counter: 'ranges' })).toMatchObject({
        clashes: 0,
        'counter calls': 6,
      });
    });

    it('UUIDs from a seed are unique', () => {
      expect(summary(UNIQUE_IDS, { method: 'uuid', machines: '4', ids: '8' })['clashes']).toBe(0);
    });
  });
});

describe('agreement and sketches', () => {
  describe('raft', () => {
    const create = (servers = '5', seed = '1') => RAFT.create({ servers, seed }) as RaftMachine;
    const same = (a: RaftEntry | undefined, b: RaftEntry | undefined) =>
      !!a && !!b && a.term === b.term && a.cmd === b.cmd;

    /** Election safety, leader completeness, state machine safety, committed entries never change. */
    function checkSafety(m: RaftMachine, before: readonly RaftEntry[], where: string): void {
      const leaders = new Map<number, Set<string>>();
      for (const e of m.elections()) {
        leaders.set(e.term, (leaders.get(e.term) ?? new Set()).add(e.leader));
        expect(e.complete, `${where}: leader of term ${e.term} lacks committed entries`).toBe(true);
      }
      for (const [term, names] of leaders)
        expect(names.size, `${where}: leaders in term ${term}`).toBe(1);
      const committed = m.committedLog();
      before.forEach((e, i) =>
        expect(same(committed[i], e), `${where}: committed ${i + 1}`).toBe(true),
      );
      for (const s of m.snapshot())
        for (let i = 0; i < s.commit; i++)
          expect(same(s.log[i], committed[i]), `${where}: ${s.name} entry ${i + 1}`).toBe(true);
    }

    it('elects one leader and commits a write on a majority', () => {
      const m = create();
      const frames = m.op('write', 'x=1');
      expect(frames.at(-1)!.vars!['committed']).toBe('yes');
      const leaders = m.snapshot().filter((s) => s.role === 'leader');
      expect(leaders).toHaveLength(1);
      expect(leaders[0].log).toEqual([{ term: leaders[0].term, cmd: 'x=1' }]);
      expect(m.committedLog()).toEqual([{ term: leaders[0].term, cmd: 'x=1' }]);
    });

    it('elects a new leader with a higher term after the leader crashes', () => {
      const m = create();
      m.op('write', 'x=1');
      const old = m.snapshot().find((s) => s.role === 'leader')!;
      m.op('crash', 'leader');
      m.op('time', '');
      const next = m.snapshot().find((s) => s.up && s.role === 'leader')!;
      expect(next.name).not.toBe(old.name);
      expect(next.term).toBeGreaterThan(old.term);
      expect(next.log[0]).toEqual({ term: old.term, cmd: 'x=1' });
    });

    it('a stale leader steps down and its uncommitted entry is replaced', () => {
      const m = create();
      m.op('write', 'x=1');
      const old = m.snapshot().find((s) => s.role === 'leader')!;
      m.op('cut', old.name);
      m.op('write', `${old.name} q=9`);
      m.op('time', '');
      m.op('write', 'y=2');
      m.op('heal', old.name);
      m.op('time', '');
      const s = m.snapshot().find((x) => x.name === old.name)!;
      expect(s.role).toBe('follower');
      expect(s.log.map((e) => e.cmd)).toEqual(['x=1', 'y=2']);
      expect(m.committedLog().map((e) => e.cmd)).toEqual(['x=1', 'y=2']);
    });

    it('repairs the log of a server that was down', () => {
      const m = create('3', '4');
      m.op('write', 'x=1');
      const follower = m.snapshot().find((s) => s.role === 'follower')!;
      m.op('crash', follower.name);
      m.op('write', 'y=2');
      m.op('write', 'z=3');
      m.op('restart', follower.name);
      m.op('time', '');
      const s = m.snapshot().find((x) => x.name === follower.name)!;
      expect(s.log.map((e) => e.cmd)).toEqual(['x=1', 'y=2', 'z=3']);
      expect(s.commit).toBe(3);
    });

    it('cannot write without a majority, and checks its input', () => {
      const m = create('3');
      m.op('write', 'x=1');
      const followers = m.snapshot().filter((s) => s.role === 'follower');
      for (const f of followers) m.op('crash', f.name);
      const v = m.op('write', 'y=2').at(-1)!.vars!;
      expect(v['committed']).toBe('no');
      expect(() => m.op('crash', followers[0].name)).toThrow(InputError);
      expect(() => m.op('restart', 'S9')).toThrow(/no S9/);
      expect(() => create().op('crash', 'leader')).toThrow(/no leader/);
    });

    it('keeps every safety rule over random crashes, cuts, restarts and writes', () => {
      const ops = ['write', 'write', 'time', 'time', 'crash', 'restart', 'cut', 'heal'];
      for (let seed = 1; seed <= 40; seed++) {
        const rand = seededRandom(seed * 101);
        const n = randomInt(rand, 3, 5);
        const m = create(String(n), String(randomInt(rand, 1, 999)));
        for (let i = 0; i < 30; i++) {
          const id = ops[randomInt(rand, 0, ops.length - 1)];
          const value =
            id === 'write'
              ? rand() < 0.25
                ? `S${randomInt(rand, 1, n)} w=${i}`
                : `v=${i}`
              : `S${randomInt(rand, 1, n)}`;
          const before = [...m.committedLog()];
          try {
            checkFrames(`raft ${seed}/${i} ${id}`, m.op(id, value), RAFT.code[id]);
          } catch (e) {
            if (!(e instanceof InputError)) throw e;
          }
          checkSafety(m, before, `seed ${seed}, op ${i} ${id} ${value}`);
        }
      }
    }, 60_000);
  });

  describe('two-phase commit', () => {
    it('commits when all vote yes, aborts on a no or a missing vote', () => {
      expect(summary(TWO_PHASE_COMMIT, {})['decision']).toBe('commit');
      expect(summary(TWO_PHASE_COMMIT, {})['messages']).toBe(12);
      expect(summary(TWO_PHASE_COMMIT, { failure: 'no', who: '1' })['decision']).toBe('abort');
      expect(summary(TWO_PHASE_COMMIT, { failure: 'participant', n: '4' })['decision']).toBe(
        'abort',
      );
    });

    it('blocks while the coordinator is down and finishes after it recovers', () => {
      const blocked = TWO_PHASE_COMMIT.run({
        ...defaultsOf(TWO_PHASE_COMMIT),
        failure: 'coordinator',
      });
      expect(blocked.at(-1)!.note).toMatch(/^Blocked/);
      expect(blocked.at(-1)!.vars!['waiting']).toBeGreaterThan(0);
      expect(summary(TWO_PHASE_COMMIT, { failure: 'recover' })['decision']).toBe('commit');
      expect(() => summary(TWO_PHASE_COMMIT, { n: '2', who: '3' })).toThrow(/no participant 3/);
    });
  });

  describe('saga', () => {
    it('undoes exactly the finished steps, newest first', () => {
      expect(summary(SAGA, { fail: 'none' })['compensations']).toBe(0);
      expect(summary(SAGA, { fail: 'pay' })['compensations']).toBe(1);
      expect(summary(SAGA, { fail: 'hotel' })['compensations']).toBe(2);
      expect(summary(SAGA, { fail: 'flight' })['compensations']).toBe(3);
      const frames = SAGA.run({ ...defaultsOf(SAGA), fail: 'flight' });
      const undone = frames
        .map((f) => f.vars?.['undoing'])
        .filter((x): x is string => typeof x === 'string');
      expect(undone).toEqual(['Hotel', 'Payment', 'Order']);
    });
  });

  describe('gossip', () => {
    it('reaches every live node, never a failed one, and needs at least log(fanout + 1) rounds', () => {
      for (let seed = 1; seed <= 30; seed++)
        for (const mode of ['push', 'pushpull'])
          for (const fanout of [1, 2, 3]) {
            const n = 4 + (seed % 13);
            const frames = GOSSIP.run({
              mode,
              n: String(n),
              fanout: String(fanout),
              seed: String(seed),
              failed: n > 6 ? '3, 5' : '0',
            });
            const v = frames.at(-1)!.vars!;
            const live = n > 6 ? n - 2 : n;
            expect(v['informed']).toBe(live);
            if (mode === 'push')
              expect(v['rounds'] as number).toBeGreaterThanOrEqual(
                Math.ceil(Math.log(live) / Math.log(fanout + 1) - 1e-9),
              );
            const nodes = frames.at(-1)!.state.panels[0];
            if (nodes.kind === 'graph' && n > 6)
              for (const id of ['N3', 'N5'])
                expect(nodes.nodes.find((x) => x.id === id)?.state).toBe('removed');
          }
      expect(() => GOSSIP.run({ ...defaultsOf(GOSSIP), failed: '1' })).toThrow(InputError);
    });
  });

  describe('vector clocks', () => {
    it('stamps events and tells happened-before from concurrent', () => {
      const run = (compare: string) =>
        VECTOR_CLOCKS.run({ ...defaultsOf(VECTOR_CLOCKS), compare }).at(-1)!.vars!['result'];
      expect(run('A2, C2')).toBe('concurrent');
      expect(run('A1, C2')).toBe('happened before');
      expect(run('C3, A3')).toBe('happened before');
      expect(run('B1, A1')).toBe('concurrent');
      const frames = VECTOR_CLOCKS.run(defaultsOf(VECTOR_CLOCKS));
      const v = (e: string) => frames.find((f) => f.vars?.['event'] === e)!.vars!['V'];
      expect(v('B2')).toBe('[1,2,0]');
      expect(v('C2')).toBe('[1,3,2]');
      expect(v('C3')).toBe('[3,3,3]');
      expect(() => VECTOR_CLOCKS.run({ script: 'B recv A', compare: 'B1, B1' })).toThrow(
        /no message from A/,
      );
    });
  });

  describe('crdt', () => {
    it('counters converge on the true total in any merge order; the naive copy loses updates', () => {
      const counter = 'A +5, B +3, A -2, C +4, B -1';
      for (const merges of ['A>B, B>C, C>A, A>B', 'C>B, B>A, A>C, C>B', 'B>A, C>A, A>B, A>C']) {
        const v = summary(CRDT, { type: 'pn', counter, merges });
        expect(v['values']).toBe('9 | 9 | 9');
        expect(v['converged']).toBe('yes');
      }
      expect(summary(CRDT, { type: 'pn', counter })['naive']).not.toBe('9 | 9 | 9');
      // G-counter skips the subtractions: 5 + 3 + 4
      expect(summary(CRDT, { type: 'g', counter })['values']).toBe('12 | 12 | 12');
      expect(summary(CRDT, { merges: 'A>B' })['converged']).toBe('no');
    });

    it('the OR-set keeps a concurrent add over a remove', () => {
      const v = summary(CRDT, {
        type: 'orset',
        replicas: '2',
        set: 'A add pen, B add cup, A remove pen, B add pen',
        merges: 'A>B, B>A',
      });
      expect(v['values']).toBe('{cup, pen} | {cup, pen}');
      const gone = summary(CRDT, {
        type: 'orset',
        replicas: '2',
        set: 'A add pen, A remove pen',
        merges: 'A>B, B>A',
      });
      expect(gone['values']).toBe('{} | {}');
    });
  });

  describe('hyperloglog', () => {
    it('computes the estimate exactly by the formula, ignoring repeats', () => {
      const items = Array.from({ length: 2000 }, (_, i) => `u${i}`);
      for (const b of [2, 3, 4, 5, 6]) {
        const r = hyperLogLog(items, b);
        const m = 2 ** b;
        const z = r.registers.reduce((s, x) => s + 2 ** -x, 0);
        expect(r.raw).toBeCloseTo((ALPHA[m] * m * m) / z, 9);
        expect(hyperLogLog([...items, ...items], b).registers).toEqual(r.registers);
        expect(r.truth).toBe(2000);
      }
      // 64 registers: typical error 13 %; allow three standard errors
      const r = hyperLogLog(items, 6);
      expect(Math.abs(r.estimate - 2000) / 2000).toBeLessThan(3 * (1.04 / 8));
    });

    it('uses linear counting while registers are still empty', () => {
      const r = hyperLogLog(['a', 'b', 'c'], 6);
      const zeros = r.registers.filter((x) => x === 0).length;
      expect(zeros).toBeGreaterThan(0);
      expect(r.estimate).toBeCloseTo(64 * Math.log(64 / zeros), 9);
      const v = summary(HYPERLOGLOG, { items: 'a b c a', extra: '0' });
      expect(v['truth']).toBe(3);
    });
  });

  describe('count-min sketch', () => {
    it('never underestimates, and the estimate is the minimum over the rows', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const rand = seededRandom(seed);
        const base = defaultsOf(COUNT_MIN_SKETCH);
        const v = { ...base, ...COUNT_MIN_SKETCH.random(rand, base) };
        const w = Number(v['width']);
        const d = Number(v['depth']);
        const s = Number(v['seed']);
        const { table, estimate, exact } = countMin(parseStream(v['stream']), w, d, s);
        for (const [x, c] of exact) {
          const e = estimate.get(x)!;
          expect(e).toBeGreaterThanOrEqual(c);
          expect(e).toBe(Math.min(...table.map((row, r) => row[cmsColumn(x, r, w, s)])));
        }
        expect(
          table.every(
            (row) =>
              row.reduce((a, b) => a + b, 0) === [...exact.values()].reduce((a, b) => a + b, 0),
          ),
        ).toBe(true);
      }
    });

    it('parses repeats and reports overestimates in the run', () => {
      expect(parseStream('dog*3 cat')).toEqual([
        ['dog', 3],
        ['cat', 1],
      ]);
      expect(
        summary(COUNT_MIN_SKETCH, { width: '4', depth: '1' })['overestimated'],
      ).toBeGreaterThan(0);
      expect(
        summary(COUNT_MIN_SKETCH, { width: '16', depth: '4', seed: '3' })['overestimated'],
      ).toBe(0);
    });
  });
});

describe('counting, finding and case studies', () => {
  describe('system design scenarios (group D)', () => {
    describe('geohash and quadtree', () => {
      it('computes the standard geohash', () => {
        // the classic example from the geohash description
        expect(geohash(10.40744, 57.64911, 11)).toBe('u4pruydqqvj');
        expect(geohash(-0.1278, 51.5074, 6)).toBe('gcpvj0');
      });

      it('both indexes find the true nearest driver', () => {
        for (let seed = 1; seed <= 40; seed++) {
          const rand = seededRandom(seed * 31);
          const values =
            GEO_INDEX.kind === 'algorithm' ? GEO_INDEX.random(rand, defaultsOf(GEO_INDEX)) : {};
          const xy = values['drivers'].split(/[\s,]+/).map(Number);
          const rx = Number(values['riderX']);
          const ry = Number(values['riderY']);
          let best = Infinity;
          for (let i = 0; i < xy.length; i += 2)
            best = Math.min(best, Math.hypot(xy[i] - rx, xy[i + 1] - ry));
          for (const mode of ['geohash', 'quadtree'])
            expect(summary(GEO_INDEX, { ...values, mode })['distance'], `${seed} ${mode}`).toBe(
              Math.round(best * 10) / 10,
            );
        }
      });

      it('measures fewer distances than there are drivers on the default map', () => {
        const geo = summary(GEO_INDEX);
        expect(geo['nearest']).toBe('D11');
        expect(Number(geo['measured'])).toBeLessThan(12);
        const quad = summary(GEO_INDEX, { mode: 'quadtree' });
        expect(quad['nearest']).toBe('D11');
        expect(Number(quad['measured'])).toBeLessThan(12);
      });
    });

    describe('inverted index', () => {
      it('AND intersects and ranks by TF-IDF', () => {
        const v = summary(INVERTED_INDEX);
        // dog: D2 D3 D5, cat: D1 D2 D3 → D2 (cat twice) before D3
        expect(v['order']).toBe('D2 D3');
        expect(v['results']).toBe(2);
      });

      it('OR unites the lists', () => {
        expect(summary(INVERTED_INDEX, { mode: 'or', query: 'mat birds' })['order']).toBe(
          'D4 D1 D5',
        );
        expect(summary(INVERTED_INDEX, { mode: 'or', query: 'dog cat' })['results']).toBe(4);
      });

      it('a missing word gives an empty AND', () => {
        expect(summary(INVERTED_INDEX, { query: 'dog zebra' })['results']).toBe(0);
        expect(() => summary(INVERTED_INDEX, { query: 'the and' })).toThrow(InputError);
      });
    });

    describe('url shortener', () => {
      it('base 62 encodes ids', () => {
        expect(base62(0).code).toBe('0');
        expect(base62(61).code).toBe('Z');
        expect(base62(62).code).toBe('10');
        expect(base62(125000).code).toBe('ww8');
        expect(base62(3843).code).toBe('ZZ');
      });

      it('counts cache hits and database reads', () => {
        for (const stage of ['one', 'cache', 'many']) {
          const v = summary(URL_SHORTENER, { stage });
          // 12 requests with 4 redirects per link: requests 1, 6, 11 shorten
          expect(v['writes']).toBe(3);
          expect(v['reads']).toBe(9);
          if (stage === 'one') expect(v['database reads']).toBe(9);
          else expect(Number(v['database reads'])).toBe(Number(v['misses']));
          expect(Number(v['hits']) + Number(v['misses'])).toBe(stage === 'one' ? 0 : 9);
        }
      });

      it('many servers hand out different ids from their own ranges', () => {
        const v = summary(URL_SHORTENER, {
          stage: 'many',
          ratio: '1',
          requests: '12',
          firstId: '0',
        });
        // writes on requests 1, 3, 5, … go round robin to S1, S3, S2, S1, S3, S2
        expect(v['codes']).toBe(
          ['0', 2000, 1000, 1, 2001, 1001].map((id) => base62(Number(id)).code).join(' '),
        );
      });
    });

    describe('news feed', () => {
      const net = makeNetwork(7, 5);
      const events = 'BACDABEFGA'.split('').map((c, i) => ({
        user: 'ABCDEFG'.indexOf(c),
        kind: i % 3 === 2 ? ('read' as const) : ('post' as const),
      }));

      it('every strategy shows the same feeds', () => {
        const feeds = (mode: 'push' | 'pull' | 'hybrid') =>
          simulate(net, events, mode, 4).map((s) => s.feed.join(' '));
        expect(feeds('pull')).toEqual(feeds('push'));
        expect(feeds('hybrid')).toEqual(feeds('push'));
        expect(feeds('push').some((f) => f.length > 0)).toBe(true);
      });

      it('push pays per follower, pull pays per followee', () => {
        expect(followersOf(net, 0).length).toBe(6);
        const push = simulate(net, events, 'push', 4);
        const pull = simulate(net, events, 'pull', 4);
        events.forEach((e, i) => {
          if (e.kind === 'post') {
            expect(push[i].writes).toBe(1 + followersOf(net, e.user).length);
            expect(pull[i].writes).toBe(1);
          } else {
            expect(push[i].reads).toBe(1);
            expect(pull[i].reads).toBe(net.follows[e.user].length);
          }
        });
        // the celebrity A is never pushed in hybrid
        const hybrid = simulate(net, events, 'hybrid', 4);
        events.forEach((e, i) => {
          if (e.kind === 'post' && e.user === 0) expect(hybrid[i].writes).toBe(1);
        });
      });

      it('the summary compares all three strategies', () => {
        const v = summary(NEWS_FEED);
        expect(v['writes']).toBe(Number(v['push']) - Number(v['reads']));
      });
    });

    describe('chat', () => {
      const chat = () => {
        const m = CHAT_SYSTEM.create(defaultsOf(CHAT_SYSTEM)) as ChatMachine;
        for (const [id, value] of CHAT_SYSTEM.initial) m.op(id, value);
        return m;
      };

      it('delivers to online users and stores for offline ones', () => {
        const m = chat();
        expect(m.messages.map((x) => x.status)).toEqual(['sent', 'delivered']);
        m.op('connect', 'dan');
        expect(m.messages[0].status).toBe('delivered');
        m.op('read', 'dan');
        expect(m.messages[0].status).toBe('read');
        expect(() => m.op('read', 'dan')).toThrow(InputError);
      });

      it('a lost connection times out after the heartbeat timeout', () => {
        const m = chat();
        m.op('drop', 'bob');
        m.op('send', 'ann>bob hello?');
        expect(m.messages.at(-1)!.status).toBe('sent');
        m.op('tick', '');
        m.op('tick', '');
        expect(m.status('bob')).toBe('online'); // 20 s < 30 s
        m.op('tick', '');
        expect(m.status('bob')).toBe('offline');
        expect(m.status('ann')).toBe('online');
        m.op('connect', 'bob');
        expect(m.messages.at(-1)!.status).toBe('delivered');
      });

      it('rejects impossible operations', () => {
        const m = chat();
        expect(() => m.op('send', 'dan>ann hi')).toThrow(/offline/);
        expect(() => m.op('connect', 'ann')).toThrow(/already/);
        expect(() => m.op('send', 'ann>ann hi')).toThrow(InputError);
        expect(() => m.op('connect', 'zed')).toThrow(InputError);
      });
    });

    describe('ride hailing', () => {
      it('matches the true nearest free, fresh driver', () => {
        for (let seed = 1; seed <= 30; seed++) {
          const values: FieldValues = {
            ...defaultsOf(RIDE_HAILING),
            ...(RIDE_HAILING.kind === 'algorithm'
              ? RIDE_HAILING.random(seededRandom(seed * 13), defaultsOf(RIDE_HAILING))
              : {}),
            answer: 'accept',
          };
          const frames = (
            RIDE_HAILING.kind === 'algorithm' ? RIDE_HAILING.run(values) : []
          ) as Frame<Scene>[];
          const end = frames.at(-1)!;
          const plane = end.state.panels.find((p) => p.kind === 'plane');
          const table = end.state.panels.find((p) => p.kind === 'matrix');
          if (plane?.kind !== 'plane' || table?.kind !== 'matrix') throw new Error('panels');
          const rx = Number(values['riderX']);
          const ry = Number(values['riderY']);
          let best = Infinity;
          table.rows.forEach((row, i) => {
            const status = String(row[5].value);
            if (status === 'busy' || status === 'stale') return;
            const p = plane.points.find((q) => q.id === `d${i}`)!;
            best = Math.min(best, Math.hypot(p.x - rx, p.y - ry));
          });
          if (best === Infinity) expect(end.vars!['matched']).toBe('–');
          else expect(end.vars!['distance'], `seed ${seed}`).toBe(Math.round(best * 10) / 10);
        }
      });

      it('a decline passes the trip to the next nearest', () => {
        const a = summary(RIDE_HAILING, { answer: 'accept' });
        const b = summary(RIDE_HAILING, { answer: 'decline' });
        expect(b['offers']).toBe(2);
        expect(b['matched']).not.toBe(a['matched']);
        expect(Number(b['distance'])).toBeGreaterThanOrEqual(Number(a['distance']));
      });
    });

    describe('video streaming', () => {
      const trace = [6, 6, 5, 3, 1.5, 0.8, 0.8, 2, 4, 6, 8, 8];

      it('buffer bookkeeping adds up', () => {
        for (const rule of ['throughput', 'buffer', 'fixed'] as const) {
          const res = stream(trace, rule, 4, 20, 'edge');
          let buffer = 0;
          res.forEach((c, i) => {
            const drained = i === 0 ? 0 : Math.min(buffer, c.download);
            expect(c.stall).toBeCloseTo(i === 0 ? 0 : Math.max(0, c.download - buffer));
            buffer = buffer - drained + 4 - c.wait;
            expect(c.buffer).toBeCloseTo(buffer);
            expect(c.buffer).toBeLessThanOrEqual(20 + 1e-9);
          });
        }
      });

      it('fixed 1080p stalls where adaptation does not', () => {
        const fixed = summary(VIDEO_STREAMING, { rule: 'fixed' });
        const adaptive = summary(VIDEO_STREAMING, { rule: 'throughput' });
        expect(Number(fixed['stalls'])).toBeGreaterThan(0);
        expect(adaptive['stalls']).toBe(0);
        expect(Number(fixed['average Mbit/s'])).toBe(5);
      });

      it('the throughput rule stays under 80 % of the last measurement', () => {
        const res = stream(trace, 'throughput', 4, 20, 'edge');
        expect(res[0].quality).toBe(0);
        res.slice(1).forEach((c) => {
          if (c.quality > 0) expect(LADDER[c.quality].rate).toBeLessThanOrEqual(0.8 * c.estimate!);
          if (c.quality < LADDER.length - 1)
            expect(LADDER[c.quality + 1].rate).toBeGreaterThan(0.8 * c.estimate!);
        });
      });
    });

    describe('design board', () => {
      const caps = { lb: 20000, app: 500, cache: 20000, db: 1000 };

      it('finds the bottleneck and the throughput', () => {
        const m = DESIGN_BOARD.create(defaultsOf(DESIGN_BOARD)) as BoardMachine;
        m.op('load', '2000');
        let r = m.report();
        expect(r.bottleneck.id).toBe('app');
        expect(r.bottleneck.util).toBe(4);
        expect(r.throughput).toBe(500);
        m.op('app', '4');
        r = m.report();
        expect(r.bottleneck.id).toBe('leader'); // 200 writes + 1,800 reads on 1,000
        expect(r.throughput).toBe(1000);
        m.op('cache', '80');
        r = m.report();
        expect(r.dbReads).toBe(360);
        expect(r.tiers.find((x) => x.id === 'leader')!.load).toBe(560);
        expect(r.bottleneck.id).toBe('app'); // exactly 100 %
        expect(r.throughput).toBe(2000);
      });

      it('replicas share reads but each applies every write', () => {
        const r = analyse({ load: 10000, reads: 80, lbs: 1, apps: 10, hit: 50, replicas: 4 }, caps);
        // reads 8,000 → 4,000 misses ÷ 4 = 1,000 each + 2,000 writes
        expect(r.tiers.find((x) => x.id === 'replica')!.load).toBe(3000);
        expect(r.tiers.find((x) => x.id === 'leader')!.load).toBe(2000);
        // 3,000 on a replica of 1,000 = 300 % beats 200 % on the app servers and the leader
        expect(r.bottleneck.id).toBe('replica');
        const m = new BoardMachine(caps);
        Object.assign(m.setup, { load: 10000, reads: 80, apps: 10, hit: 50, replicas: 4 });
        // 2,000 writes/s alone fill a replica: more replicas cannot help
        expect(m.advice(m.report())).toMatch(/cannot help: shard/);
        Object.assign(m.setup, { load: 10000, reads: 99, apps: 10, hit: 90, replicas: 2 });
        expect(m.report().bottleneck.id).toBe('app');
        expect(m.advice(m.report())).toMatch(/You would need 20/);
        Object.assign(m.setup, { load: 1500, reads: 10, apps: 4, hit: 0, replicas: 2 });
        expect(m.advice(m.report())).toMatch(/shard/);
      });
    });
  });
});
