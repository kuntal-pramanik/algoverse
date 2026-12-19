import { AlgorithmScenario, FieldValues } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { Frame } from '../../../shared/player/frame';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { Scene, SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

const DH_CODE = [
  'public: a prime p and a base g',
  'Alice picks a secret a and sends A = g^a mod p',
  'Bob picks a secret b and sends B = g^b mod p',
  'Alice computes s = B^a mod p',
  'Bob computes s = A^b mod p   (both are g^(a·b) mod p)',
  'Eve sees p, g, A and B: to get s she must find a from A (the discrete logarithm)',
  'power(x, k) mod m: for every bit of k: square; if the bit is 1: multiply by x',
];

const RSA_CODE = [
  'pick two primes p and q; n = p · q',
  'φ(n) = (p − 1) · (q − 1)',
  'pick e with 1 < e < φ and gcd(e, φ) = 1',
  'd = e⁻¹ mod φ (extended Euclid) → public key (e, n), private key (d, n)',
  'encrypt: c = m^e mod n',
  'decrypt: m = c^d mod n',
  'power(x, k) mod m: for every bit of k: square; if the bit is 1: multiply by x',
];

const PRIMES = (() => {
  const out: number[] = [];
  for (let k = 11; k < 1000; k++) if (isPrime(k)) out.push(k);
  return out;
})();

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** x^k mod m by square-and-multiply; values stay below 10^6, so products stay exact. */
export function modPow(x: number, k: number, m: number): number {
  let r = 1;
  for (const bit of k.toString(2)) {
    r = (r * r) % m;
    if (bit === '1') r = (r * x) % m;
  }
  return r;
}

/** Rows of the extended Euclid table and the inverse of e mod φ. */
export function modInverse(e: number, phi: number): { d: number; rows: number[][] } {
  const rows: number[][] = [];
  let [r0, r1] = [phi, e];
  let [t0, t1] = [0, 1];
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    rows.push([r0, r1, q, r0 - q * r1, t1]);
    [r0, r1] = [r1, r0 - q * r1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  return { d: ((t0 % phi) + phi) % phi, rows };
}

interface Item {
  readonly text: string;
  readonly state: VisualState;
}

/** Shows `x^k mod m` bit by bit; returns the result. */
function powerFrames(
  t: SceneTracer,
  setSteps: (rows: (string | number)[][], mark: number) => void,
  who: string,
  x: number,
  k: number,
  m: number,
  line: number,
  name: string,
): number {
  const bits = k.toString(2);
  const rows: (string | number)[][] = [];
  let r = 1;
  [...bits].forEach((bit, i) => {
    const sq = (r * r) % m;
    const mul = bit === '1' ? (sq * x) % m : sq;
    rows.push([
      bit,
      `${r}² mod ${m} = ${sq}`,
      bit === '1' ? `${sq} · ${x} mod ${m} = ${mul}` : '–',
    ]);
    setSteps(rows, i);
    t.snap(
      `${who}: ${name} = ${x}^${k} mod ${m}. ${k} in binary is ${bits}; bit ${i + 1} of ${bits.length} is ${bit}. Square: ${r}² mod ${m} = ${sq}${bit === '1' ? `; the bit is 1, so multiply: ${sq} · ${x} mod ${m} = ${mul}` : '; the bit is 0, so no multiplication'}.`,
      6,
      { x, k, m, bit, result: mul },
    );
    r = mul;
  });
  t.snap(
    `${who}: ${name} = ${x}^${k} mod ${m} = ${r}, after ${bits.length} squarings instead of ${k - 1} multiplications – that is what makes huge exponents usable.`,
    line,
    { [name]: r },
  );
  return r;
}

function runDh(v: FieldValues): Frame<Scene>[] {
  const p = parseOneInt(v['p'], 'the prime p', 5, 9999);
  if (!isPrime(p))
    throw new InputError(
      `${p} is not a prime; try ${PRIMES.find((q) => q > p) ?? 997}. Diffie-Hellman needs a prime modulus.`,
    );
  const g = parseOneInt(v['g'], 'the base g', 2, p - 2);
  const a = parseOneInt(v['a'], "Alice's secret a", 1, p - 2);
  const b = parseOneInt(v['b'], "Bob's secret b", 1, p - 2);
  let order = 1;
  for (let x = g; x !== 1; x = (x * g) % p) order++;

  const alice: Item[] = [];
  const bob: Item[] = [];
  const eve: Item[] = [];
  let steps: (string | number)[][] = [];
  let mark = -1;
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'p', value: p },
      { label: 'g', value: g },
      { label: 'order of g', value: order },
    ],
    panels: [
      cellsPanel(
        'Alice knows',
        alice.length ? alice.map((x) => x.text) : ['–'],
        Object.fromEntries(alice.map((x, i) => [i, x.state])),
      ),
      cellsPanel(
        'Bob knows',
        bob.length ? bob.map((x) => x.text) : ['–'],
        Object.fromEntries(bob.map((x, i) => [i, x.state])),
      ),
      cellsPanel(
        'Eve sees (the public channel)',
        eve.length ? eve.map((x) => x.text) : ['–'],
        Object.fromEntries(eve.map((x, i) => [i, x.state])),
      ),
      matrixPanel(
        'square and multiply',
        steps.length ? steps : [['–', '–', '–']],
        (row) => (row === mark ? 'active' : undefined),
        { cols: ['bit', 'square', 'multiply'], cellSize: 150 },
      ),
    ],
  }));
  const setSteps = (rows: (string | number)[][], m: number) => {
    steps = rows.map((r) => [...r]);
    mark = m;
  };
  const everyone = (text: string, state: VisualState = 'visited') => {
    for (const list of [alice, bob, eve]) list.push({ text, state });
  };

  t.snap(
    `Goal: Alice and Bob agree on a secret number while Eve reads every message they send. Each keeps a private number and sends only g raised to it, mod p. Mixing the other's public number with their own secret gives both the same value – Eve, who has neither secret, would have to undo a modular power, which is hopelessly slow for big primes.`,
    -1,
    { p, g },
  );
  everyone(`p=${p}`);
  everyone(`g=${g}`);
  t.snap(
    `Agree in public on the prime p = ${p} and the base g = ${g}. Powers of g mod p repeat after ${order} steps${order === p - 1 ? ' – the most possible, so g is a generator and every value 1…p−1 can appear' : ` (a generator would reach p − 1 = ${p - 1}); a weak g makes Eve's job easier`}.`,
    0,
    { p, g, order },
  );
  alice.push({ text: `a=${a}`, state: 'pivot' });
  const A = powerFrames(t, setSteps, 'Alice', g, a, p, 1, 'A');
  bob.push({ text: `b=${b}`, state: 'pivot' });
  const B = powerFrames(t, setSteps, 'Bob', g, b, p, 2, 'B');
  steps = [];
  mark = -1;
  everyone(`A=${A}`, 'new');
  everyone(`B=${B}`, 'new');
  t.snap(
    `They swap the public values: Alice sends A = ${A}, Bob sends B = ${B}. Eve copies both.`,
    2,
    { A, B },
  );
  const sA = powerFrames(t, setSteps, 'Alice', B, a, p, 3, 's');
  alice.push({ text: `s=${sA}`, state: 'found' });
  const sB = powerFrames(t, setSteps, 'Bob', A, b, p, 4, 's');
  bob.push({ text: `s=${sB}`, state: 'found' });
  steps = [];
  mark = -1;
  t.snap(
    `Both have s = ${sA}${sA === sB ? '' : ` and ${sB}`}: B^a = (g^b)^a and A^b = (g^a)^b are both g^(a·b) = ${g}^${a * b} mod ${p}. The secret itself never crossed the network.`,
    4,
    { s: sA },
  );
  let tries = 0;
  let found = -1;
  for (let x = 1, y = g % p; x <= p; x++, y = (y * g) % p) {
    tries++;
    if (y === A) {
      found = x;
      break;
    }
  }
  eve.push({ text: `a=${found}?`, state: 'swap' });
  t.snap(
    `Eve tries a = 1, 2, 3 … until ${g}^a mod ${p} = ${A}: she needs ${plural(tries, 'try', 'tries')} and finds a = ${found}${found !== a ? ` (not Alice's ${a}, but it works just as well, because powers of g repeat every ${order} steps)` : ''}. With this tiny p that is easy; with a 2048-bit p the same search would take longer than the age of the universe.`,
    5,
    { tries, found },
  );
  return t.finish(
    `Shared secret s = ${sA}, computed by both sides from 2 public values; Eve saw p, g, A and B. Each side needed only a few squarings per power. Diffie-Hellman alone does not prove who is on the other end – a man in the middle could run one exchange with each side – so real protocols (TLS) sign the public values.`,
    4,
    { s: sA, A, B, eveTries: tries },
  );
}

function runRsa(v: FieldValues): Frame<Scene>[] {
  const p = parseOneInt(v['rp'], 'the prime p', 3, 997);
  const q = parseOneInt(v['rq'], 'the prime q', 3, 997);
  for (const x of [p, q])
    if (!isPrime(x))
      throw new InputError(
        `${x} is not a prime; try ${PRIMES.find((y) => y > x) ?? 997}. RSA needs two primes.`,
      );
  if (p === q) throw new InputError('Pick two different primes for p and q.');
  const n = p * q;
  const phi = (p - 1) * (q - 1);
  const e = parseOneInt(v['e'], 'the public exponent e', 2, 999999);
  if (e >= phi) throw new InputError(`e must be smaller than φ = (${p} − 1)(${q} − 1) = ${phi}.`);
  const common = gcd(e, phi);
  if (common !== 1) {
    let ok = 3;
    while (gcd(ok, phi) !== 1) ok += 2;
    throw new InputError(
      `gcd(e, φ) = gcd(${e}, ${phi}) = ${common}, so e has no inverse; pick an e with no common factor, e.g. ${ok}.`,
    );
  }
  const m = parseOneInt(v['msg'], 'the message m', 0, 999999);
  if (m >= n) throw new InputError(`The message must be smaller than n = ${p} · ${q} = ${n}.`);
  const { d, rows } = modInverse(e, phi);

  const keys: Item[] = [];
  let steps: (string | number)[][] = [];
  let mark = -1;
  let euclid: number[][] = [];
  let shownEuclid = 0;
  const t = new SceneTracer(() => ({
    chips: [
      { label: 'n', value: n },
      { label: 'φ(n)', value: phi },
      { label: 'message', value: m },
    ],
    panels: [
      cellsPanel(
        'keys and numbers',
        keys.length ? keys.map((x) => x.text) : ['–'],
        Object.fromEntries(keys.map((x, i) => [i, x.state])),
      ),
      shownEuclid
        ? matrixPanel(
            'extended Euclid: φ and e',
            euclid.slice(0, shownEuclid),
            (row) => (row === shownEuclid - 1 ? 'active' : undefined),
            { cols: ['r₀', 'r₁', 'q', 'r₀ − q·r₁', 't'], cellSize: 70 },
          )
        : matrixPanel(
            'square and multiply',
            steps.length ? steps : [['–', '–', '–']],
            (row) => (row === mark ? 'active' : undefined),
            { cols: ['bit', 'square', 'multiply'], cellSize: 170 },
          ),
    ],
  }));
  const setSteps = (r: (string | number)[][], k: number) => {
    steps = r.map((x) => [...x]);
    mark = k;
  };

  t.snap(
    `Goal: let anybody lock a message with a public key that only the owner can unlock. RSA multiplies two secret primes; the product n is public, but undoing the lock needs φ(n), and computing φ(n) needs the two primes – finding them from n is the hard problem that keeps RSA safe.`,
    -1,
    { p, q },
  );
  keys.push({ text: `p=${p}`, state: 'pivot' }, { text: `q=${q}`, state: 'pivot' });
  keys.push({ text: `n=${n}`, state: 'new' });
  t.snap(`Multiply the primes: n = ${p} · ${q} = ${n}. n is public; p and q stay secret.`, 0, {
    n,
  });
  keys.push({ text: `φ=${phi}`, state: 'pivot' });
  t.snap(
    `φ(n) = (${p} − 1) · (${q} − 1) = ${p - 1} · ${q - 1} = ${phi}: how many numbers below n share no factor with it. Only someone who knows p and q can compute it.`,
    1,
    { phi },
  );
  keys.push({ text: `e=${e}`, state: 'new' });
  t.snap(
    `The public exponent e = ${e}: 1 < ${e} < ${phi} and gcd(${e}, ${phi}) = 1, so e has an inverse mod φ.`,
    2,
    { e, gcd: 1 },
  );
  euclid = rows;
  for (let i = 0; i < rows.length; i++) {
    shownEuclid = i + 1;
    const [r0, r1, qq, rr, tt] = rows[i];
    t.snap(
      `Extended Euclid, step ${i + 1}: ${r0} = ${qq} · ${r1} + ${rr}. The helper t = ${tt} tracks how ${r1} is written as a multiple of e mod φ.`,
      3,
      { r0, r1, q: qq, r: rr, t: tt },
    );
  }
  keys.push({ text: `d=${d}`, state: 'found' });
  t.snap(
    `The remainder reached 1 (they share no factor), and the last t gives d = ${d}. Check: ${e} · ${d} = ${e * d} = ${Math.floor((e * d) / phi)} · ${phi} + ${(e * d) % phi}, so e · d mod φ = 1. Public key (e, n) = (${e}, ${n}); private key (d, n) = (${d}, ${n}).`,
    3,
    { d, check: (e * d) % phi },
  );
  shownEuclid = 0;
  const c = powerFrames(t, setSteps, 'Anyone with the public key', m, e, n, 4, 'c');
  keys.push({ text: `c=${c}`, state: 'swap' });
  const back = powerFrames(t, setSteps, 'The owner of d', c, d, n, 5, 'm');
  keys.push({ text: `m=${back}`, state: back === m ? 'sorted' : 'removed' });
  steps = [];
  mark = -1;
  t.snap(
    `Decrypting gives ${back}${back === m ? ' – the original message' : ''}. It works because e · d = 1 + k · φ, and m^φ ≡ 1 (mod n) by Euler's theorem, so (m^e)^d = m · (m^φ)^k ≡ m.`,
    5,
    { m: back },
  );
  return t.finish(
    `Message ${m} → ciphertext ${c} → message ${back}. Encrypting used ${plural(e.toString(2).length, 'squaring')}, decrypting ${plural(d.toString(2).length, 'squaring')}. Here n = ${n} is factored instantly; real RSA uses primes of about 1024 bits each, and padding (OAEP) so that equal messages do not give equal ciphertexts.`,
    5,
    { n, e, d, c, decrypted: back },
  );
}

export const DIFFIE_HELLMAN_RSA: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'diffie-hellman-rsa',
  legend: [
    { state: 'pivot', label: 'Secret' },
    { state: 'new', label: 'Public, just computed' },
    { state: 'found', label: 'Shared secret / private key' },
    { state: 'swap', label: 'Ciphertext or Eve’s guess' },
    { state: 'active', label: 'Current step of the power' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Method',
      kind: 'choice',
      default: 'dh',
      options: [
        { id: 'dh', label: 'Diffie-Hellman' },
        { id: 'rsa', label: 'RSA' },
      ],
    },
    { id: 'p', label: 'DH: prime p', kind: 'number', default: '23', min: 5, max: 9999 },
    { id: 'g', label: 'DH: base g', kind: 'number', default: '5', min: 2, max: 9997 },
    { id: 'a', label: 'DH: Alice’s secret a', kind: 'number', default: '6', min: 1, max: 9997 },
    { id: 'b', label: 'DH: Bob’s secret b', kind: 'number', default: '15', min: 1, max: 9997 },
    { id: 'rp', label: 'RSA: prime p', kind: 'number', default: '61', min: 3, max: 997 },
    { id: 'rq', label: 'RSA: prime q', kind: 'number', default: '53', min: 3, max: 997 },
    {
      id: 'e',
      label: 'RSA: public exponent e',
      kind: 'number',
      default: '17',
      min: 2,
      max: 999999,
    },
    {
      id: 'msg',
      label: 'RSA: message m (< n)',
      kind: 'number',
      default: '65',
      min: 0,
      max: 999999,
    },
  ],
  examples: [
    { label: 'RSA with p = 61, q = 53', values: { mode: 'rsa' } },
    { label: 'Weak base: g = 2 mod 23', values: { g: '2' } },
    { label: 'Bigger prime', values: { p: '7919', g: '7', a: '1234', b: '4321' } },
  ],
  help: 'Diffie-Hellman agrees on a shared key; RSA locks a message with a public key. Both rest on fast modular powers (square and multiply) that are easy to compute and hard to undo.',
  code: (v) => (v['mode'] === 'rsa' ? RSA_CODE : DH_CODE),
  random: (rand, v) => {
    const prime = (lo: number, hi: number) => {
      const xs = PRIMES.filter((x) => x >= lo && x <= hi);
      return xs[randomInt(rand, 0, xs.length - 1)];
    };
    if (rand() < 0.5) {
      const p = prime(11, 997);
      return {
        ...v,
        mode: 'dh',
        p: String(p),
        g: String(randomInt(rand, 2, p - 2)),
        a: String(randomInt(rand, 2, p - 2)),
        b: String(randomInt(rand, 2, p - 2)),
      };
    }
    const p = prime(11, 199);
    let q = prime(11, 199);
    while (q === p) q = prime(11, 199);
    const phi = (p - 1) * (q - 1);
    let e = [3, 5, 7, 11, 13, 17, 65537][randomInt(rand, 0, 5)];
    while (gcd(e, phi) !== 1) e += 2;
    return {
      ...v,
      mode: 'rsa',
      rp: String(p),
      rq: String(q),
      e: String(e),
      msg: String(randomInt(rand, 2, p * q - 1)),
    };
  },
  run: (v) => (v['mode'] === 'rsa' ? runRsa(v) : runDh(v)),
};
