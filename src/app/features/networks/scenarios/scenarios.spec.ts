import { AlgorithmScenario, FieldValues, defaultsOf } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { seededRandom } from '../../../shared/random/seeded-random';
import { CRC_HAMMING, crcRemainder, hammingEncode, hammingSyndrome } from './crc-hamming';
import { DIFFIE_HELLMAN_RSA, isPrime, modInverse, modPow } from './diffie-hellman-rsa';
import { SHA_256, bitDistance, sha256, utf8 } from './sha-256';
import { TCP_CONGESTION, congestion } from './tcp-congestion';
import { TCP_SLIDING_WINDOW, slidingWindow } from './tcp-sliding-window';

/** Vars of the summary frame of a run on the defaults plus `values`. */
const summary = (s: AlgorithmScenario, values: FieldValues = {}) =>
  s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars ?? {};

const bits = (t: string) => [...t].map(Number);

describe('networks scenarios', () => {
  it('sliding window delivers every packet in order and resends as each strategy says', () => {
    const base = defaultsOf(TCP_SLIDING_WINDOW);
    const run = (v: FieldValues) => slidingWindow({ ...base, ...v });
    // go-back-N resends the lost packet and the three sent after it
    expect(run({}).sends).toBe(12);
    // selective repeat resends only the lost packets
    expect(run({ mode: 'sr', lost: '3 6' }).sends).toBe(10);
    expect(run({ lost: 'none' }).sends).toBe(8);
    for (let seed = 1; seed <= 40; seed++) {
      const v = { ...base, ...TCP_SLIDING_WINDOW.random(seededRandom(seed), base) };
      const r = slidingWindow(v);
      const n = Number(v['packets']);
      expect(r.delivered, JSON.stringify(v)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(r.sends).toBeGreaterThanOrEqual(n);
      if (v['mode'] === 'sr' && v['lostAcks'] === 'none')
        expect(r.sends).toBe(n + (v['lost'] === 'none' ? 0 : new Set(v['lost'].split(' ')).size));
    }
    expect(() => slidingWindow({ ...base, lost: '0' })).toThrow(InputError);
    expect(() => slidingWindow({ ...base, lost: '9' })).toThrow(/between 1 and 8/);
  });

  it('congestion control doubles, adds one and cuts the window on losses', () => {
    const losses = new Map([
      [11, 'dup' as const],
      [20, 'dup' as const],
      [15, 'timeout' as const],
    ]);
    const reno = congestion('reno', 16, 26, losses).map((r) => r.cwnd);
    expect(reno.slice(0, 12)).toEqual([1, 2, 4, 8, 16, 17, 18, 19, 20, 21, 22, 11]);
    expect(reno[15]).toBe(1); // after the timeout in round 15
    const tahoe = congestion('tahoe', 16, 26, losses).map((r) => r.cwnd);
    expect(tahoe[11]).toBe(1); // Tahoe restarts after duplicate ACKs as well
    expect(summary(TCP_CONGESTION)['sent']).toBe(reno.reduce((s, x) => s + x, 0));
    expect(() => summary(TCP_CONGESTION, { dup: '5', timeouts: '5' })).toThrow(/both/);
  });

  it('CRC finds the textbook remainder and detects every single flipped bit', () => {
    expect(crcRemainder(bits('11010011101100000'), bits('1011')).join('')).toBe('100');
    expect(summary(CRC_HAMMING)['crc']).toBe('100');
    const data = bits('1101011011');
    const gen = bits('10011');
    const frame = [...data, ...crcRemainder([...data, 0, 0, 0, 0], gen)];
    expect(crcRemainder(frame, gen).every((b) => b === 0)).toBe(true);
    for (let i = 0; i < frame.length; i++) {
      const bad = [...frame];
      bad[i] ^= 1;
      expect(crcRemainder(bad, gen).some((b) => b === 1)).toBe(true);
      expect(
        summary(CRC_HAMMING, { data: '1101011011', generator: '10011', flip: String(i + 1) })[
          'detected'
        ],
      ).toBe(true);
    }
    expect(summary(CRC_HAMMING, { flip: '0' })['detected']).toBe(false);
    expect(() => summary(CRC_HAMMING, { generator: '0101' })).toThrow(/start with 1/);
    expect(() => summary(CRC_HAMMING, { flip: '30' })).toThrow(/17 bits/);
  });

  it('Hamming code repairs any single flipped bit', () => {
    expect(hammingEncode(bits('1011')).join('')).toBe('0110011');
    for (const data of ['1', '1011', '0110', '11010011101', '1111000011110000']) {
      const word = hammingEncode(bits(data));
      expect(hammingSyndrome(word)).toBe(0);
      for (let i = 0; i < word.length; i++) {
        const bad = [...word];
        bad[i] ^= 1;
        expect(hammingSyndrome(bad)).toBe(i + 1);
        const out = summary(CRC_HAMMING, { mode: 'hamming', data, flip: String(i + 1) });
        expect(out['data']).toBe(data);
        expect(out['syndrome']).toBe(i + 1);
      }
    }
  });

  it('Diffie-Hellman gives both sides the same secret', () => {
    expect(summary(DIFFIE_HELLMAN_RSA)).toMatchObject({ A: 8, B: 19, s: 2 });
    for (const [p, g, a, b] of [
      [23, 5, 6, 15],
      [97, 5, 30, 61],
      [7919, 7, 1234, 4321],
      [101, 2, 99, 1],
    ]) {
      const s = summary(DIFFIE_HELLMAN_RSA, {
        p: String(p),
        g: String(g),
        a: String(a),
        b: String(b),
      });
      expect(s['s']).toBe(modPow(g, (a * b) % (p - 1), p));
      expect(s['s']).toBe(modPow(modPow(g, a, p), b, p));
    }
    expect(() => summary(DIFFIE_HELLMAN_RSA, { p: '21' })).toThrow(/not a prime/);
    expect(() => summary(DIFFIE_HELLMAN_RSA, { g: '22' })).toThrow(InputError);
  });

  it('RSA decrypts to the original message', () => {
    expect(summary(DIFFIE_HELLMAN_RSA, { mode: 'rsa' })).toMatchObject({
      n: 3233,
      d: 2753,
      c: 2790,
      decrypted: 65,
    });
    for (const [p, q, e] of [
      [11, 13, 7],
      [61, 53, 17],
      [997, 991, 65537],
    ]) {
      const phi = (p - 1) * (q - 1);
      const { d } = modInverse(e, phi);
      expect((e * d) % phi).toBe(1);
      for (const m of [0, 1, 2, 42, p * q - 1])
        expect(modPow(modPow(m, e, p * q), d, p * q)).toBe(m);
    }
    expect(isPrime(97)).toBe(true);
    expect(isPrime(91)).toBe(false);
    const rsa = (v: FieldValues) => summary(DIFFIE_HELLMAN_RSA, { mode: 'rsa', ...v });
    expect(() => rsa({ e: '3' })).toThrow(/gcd/);
    expect(() => rsa({ rq: '61' })).toThrow(/different/);
    expect(() => rsa({ msg: '5000' })).toThrow(/smaller than n/);
  });

  it('SHA-256 matches the published test vectors', () => {
    expect(sha256(utf8('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256(utf8(''))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256(utf8('The quick brown fox jumps over the lazy dog'))).toBe(
      'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592',
    );
    // two blocks
    expect(sha256(utf8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
    expect(summary(SHA_256)['hash']).toBe(sha256(utf8('abc')));
    expect(summary(SHA_256, { message: '' })['hash']).toBe(sha256(utf8('')));
    expect(summary(SHA_256)['differentBits']).toBe(
      bitDistance(sha256(utf8('abc')), sha256(utf8('abb'))),
    );
    expect(() => summary(SHA_256, { message: 'x'.repeat(56) })).toThrow(/55 bytes/);
  });
});
