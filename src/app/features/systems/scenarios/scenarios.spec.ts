import { RESERVOIR_SAMPLING, fairness, reservoir } from './reservoir-sampling';
import { randomInt, seededRandom } from '../../../shared/random/seeded-random';
import { RingMachine } from './consistent-hashing';
import { LsmMachine } from './lsm-tree';
import { LZ77 } from './lz77';
import { MERKLE_TREE, merkleLevels } from './merkle-tree';
import { PAGERANK } from './pagerank';
import { RATE_LIMITER } from './rate-limiter';

describe('systems scenarios', () => {
  it('consistent hashing only moves keys to the new server or from the removed one', () => {
    for (const replicas of [1, 3]) {
      const m = new RingMachine(replicas);
      m.op('add', 'S1');
      m.op('add', 'S2');
      m.op('key', 'ann bob cat dan eve fox gus ida');
      const before = m.assignment();
      m.op('add', 'S3');
      const after = m.assignment();
      for (const k of Object.keys(before)) if (after[k] !== before[k]) expect(after[k]).toBe('S3');
      m.op('remove', 'S3');
      expect(m.assignment()).toEqual(before);
      expect(() => m.op('add', 's1')).toThrow(/already/);
      expect(() => m.op('remove', 'S9')).toThrow(/no server/);
      m.op('remove', 'S1');
      m.op('remove', 'S2');
      expect(m.assignment()['ann']).toBeUndefined();
    }
  });

  it('rate limiters allow what their definition says', () => {
    const run = (mode: string, times: string) =>
      RATE_LIMITER.run({ mode, times, limit: '3', window: '10' }).at(-1)!.vars!;
    const burst = '8, 9, 9, 10, 11, 11';
    expect(run('fixed', burst)['verdict']).toBe('111111');
    expect(run('fixed', burst)['peak']).toBe(6);
    expect(run('sliding', burst)['verdict']).toBe('111000');
    expect(run('sliding', '1, 2, 3, 10, 11, 12')['verdict']).toBe('111011');
    expect(run('bucket', burst)['verdict']).toBe('111000');
    expect(run('bucket', '0, 0, 0, 0, 10, 10, 10, 10')['verdict']).toBe('11101110');
    expect(() => run('fixed', '5, 4')).toThrow(/backwards/);
  });

  it('LSM tree reads like a plain map after random writes and deletes', () => {
    const rand = seededRandom(6);
    const m = new LsmMachine(3);
    const model = new Map<string, string>();
    for (let i = 0; i < 200; i++) {
      const k = 'abcdefg'[randomInt(rand, 0, 6)];
      if (rand() < 0.7) {
        m.op('put', `${k}=${i}`);
        model.set(k, String(i));
      } else {
        m.op('delete', k);
        model.delete(k);
      }
      for (const key of 'abcdefgz') expect(m.read(key)).toBe(model.get(key));
      const key = 'abcdefgz'[randomInt(rand, 0, 7)];
      const got = m.op('get', key).at(-1)!.vars!['value'];
      expect(['none', 'deleted'].includes(got as string) ? undefined : got).toBe(model.get(key));
    }
    expect(() => m.op('put', 'a')).toThrow(/key=value/);
  });

  it('Merkle proofs verify for every block and the comparison finds the changed ones', () => {
    const blocks = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    for (let n = 2; n <= blocks.length; n++)
      for (let index = 0; index < n; index++)
        expect(
          MERKLE_TREE.run({
            mode: 'proof',
            blocks: blocks.slice(0, n).join(),
            index: String(index),
          }).at(-1)!.vars!['valid'],
        ).toBe(true);
    const diff = (copy: string) =>
      MERKLE_TREE.run({ mode: 'diff', blocks: blocks.join(), copy }).at(-1)!.vars!;
    expect(diff('a,b,X,d,e,f,Y')['different']).toBe('2 6');
    expect(diff(blocks.join())['compared']).toBe(1);
    expect(() => diff('a,b')).toThrow(/same number/);
    expect(merkleLevels(['a', 'b']).at(-1)![0].hash).not.toBe(
      merkleLevels(['b', 'a']).at(-1)![0].hash,
    );
  });

  it('PageRank sums to 1 and reaches the fixed point', () => {
    const run = (links: string, damping = '85') => PAGERANK.run({ links, damping }).at(-1)!.vars!;
    const v = run('A>B, A>C, B>C, C>A, D>C, D>B, E>C, E>D');
    expect(v['sum']).toBe('1.000');
    expect(v['order']).toMatch(/^[AC]{2}B/);
    expect(run('A>B, B>C')['sum']).toBe('1.000');
    expect(run('A>B, B>A', '0')['rounds']).toBe(1);
    expect(() => run('A>A')).toThrow(/itself/);
    expect(() => run('A-B')).toThrow(/not a link/);
  });

  it('LZ77 decodes back to the input', () => {
    const rand = seededRandom(9);
    for (let r = 0; r < 100; r++) {
      const text = Array.from(
        { length: randomInt(rand, 1, 28) },
        () => 'abc'[randomInt(rand, 0, 2)],
      ).join('');
      const window = String(randomInt(rand, 1, 24));
      expect(LZ77.run({ text, window }).at(-1)!.vars!['decoded']).toBe(text);
    }
    expect(LZ77.run({ text: 'aaaaaaaaaa', window: '10' }).at(-1)!.vars!['tokens']).toBe(2);
  });
});

describe('reservoir sampling', () => {
  it('keeps k different items of the stream', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rand = seededRandom(seed);
      const n = randomInt(rand, 1, 30);
      const k = randomInt(rand, 1, n);
      const s = reservoir(n, k, rand);
      expect(s.length).toBe(k);
      expect(new Set(s).size).toBe(k);
      expect(s.every((i) => i >= 0 && i < n)).toBe(true);
    }
  });

  it('gives every item the same chance k / n', () => {
    const counts = fairness(10, 3, 4000, 5);
    for (const c of counts) expect(Math.abs(c - 1200)).toBeLessThan(150);
  });

  it('reports the sample of the run and refuses k larger than the stream', () => {
    const v = RESERVOIR_SAMPLING.run({ stream: 'a b c d e', k: '2', seed: '3' }).at(-1)!.vars!;
    expect(String(v['sample']).split(' ')).toHaveLength(2);
    expect(() => RESERVOIR_SAMPLING.run({ stream: 'a b', k: '3', seed: '1' })).toThrow(/larger/);
  });
});
