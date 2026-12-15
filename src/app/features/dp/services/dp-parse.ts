import { parseNumberList } from '../../../shared/random/seeded-random';
import { DpAlgorithmId, DpInput } from '../models/dp';

export const DP_LIMITS = {
  fibN: [2, 25],
  str: 10,
  items: 7,
  weight: [1, 15],
  value: [0, 99],
  capacity: [1, 15],
  coins: 6,
  coin: [1, 50],
  amount: [1, 25],
  seq: [2, 14],
  dims: [3, 7],
  dim: [1, 99],
  prices: [1, 12],
  price: [0, 99],
  set: [1, 8],
  setValue: [1, 50],
  target: [0, 40],
  gridSize: 6,
  cost: [0, 99],
  text: 16,
  dict: 10,
} as const;

/** The editable fields as text, the way the form and shared links hold them. */
export type DpRawInput = Readonly<Record<Exclude<keyof DpInput, 'partition'>, string>> & {
  readonly partition: boolean;
};
export type DpField = keyof DpRawInput;

/** Fields each algorithm reads – only these go into a shared link. */
export const DP_FIELDS: Readonly<Record<DpAlgorithmId, readonly DpField[]>> = {
  fibonacci: ['n'],
  lcs: ['a', 'b'],
  knapsack: ['weights', 'values', 'capacity'],
  'edit-distance': ['a', 'b'],
  'coin-change': ['coins', 'amount'],
  lis: ['seq'],
  'matrix-chain': ['dims'],
  'rod-cutting': ['prices'],
  'subset-sum': ['set', 'target', 'partition'],
  'min-path-sum': ['grid'],
  lps: ['a'],
  'word-break': ['text', 'dict'],
};

export function toRaw(v: DpInput): DpRawInput {
  const list = (x: readonly (number | string)[]) => x.join(', ');
  return {
    n: String(v.n),
    a: v.a,
    b: v.b,
    weights: list(v.weights),
    values: list(v.values),
    capacity: String(v.capacity),
    coins: list(v.coins),
    amount: String(v.amount),
    seq: list(v.seq),
    dims: list(v.dims),
    prices: list(v.prices),
    set: list(v.set),
    target: String(v.target),
    partition: v.partition,
    grid: v.grid.map((r) => r.join(' ')).join('; '),
    text: v.text,
    dict: list(v.dict),
  };
}

/**
 * Validates what the learner typed (or a link carried) for algorithm `id`. Returns the new input,
 * or null after passing a friendly message to `err`.
 */
export function parseDpInput(
  id: DpAlgorithmId,
  base: DpInput,
  raw: DpRawInput,
  err: (message: string) => null,
): DpInput | null {
  const int = (s: string) => (/^\s*-?\d+\s*$/.test(s) ? Number(s) : NaN);
  const word = (s: string) => s.trim().toUpperCase();
  switch (id) {
    case 'fibonacci': {
      const n = int(raw.n);
      const [lo, hi] = DP_LIMITS.fibN;
      if (!(n >= lo && n <= hi)) return err(`n must be a whole number from ${lo} to ${hi}.`);
      return { ...base, n };
    }
    case 'lcs':
    case 'edit-distance': {
      const a = word(raw.a);
      const b = word(raw.b);
      for (const [label, s] of [
        ['First', a],
        ['Second', b],
      ] as const) {
        if (!s) return err(`${label} word is empty – type some letters.`);
        if (!/^[A-Z0-9]+$/.test(s))
          return err(`${label} word may only contain letters and digits (no spaces).`);
        if (s.length > DP_LIMITS.str)
          return err(
            `${label} word is too long – keep it to ${DP_LIMITS.str} characters so the table fits.`,
          );
      }
      return { ...base, a, b };
    }
    case 'knapsack': {
      const w = parseNumberList(raw.weights, 20);
      const v = parseNumberList(raw.values, 20);
      const cap = int(raw.capacity);
      if (!w.length) return err('Enter at least one item weight, e.g. 1, 3, 4, 5.');
      if (w.length !== v.length)
        return err(`You gave ${w.length} weights but ${v.length} values – every item needs both.`);
      if (w.length > DP_LIMITS.items)
        return err(`Use at most ${DP_LIMITS.items} items so the table stays readable.`);
      if (w.some((x) => x < DP_LIMITS.weight[0] || x > DP_LIMITS.weight[1]))
        return err(`Weights must be between ${DP_LIMITS.weight[0]} and ${DP_LIMITS.weight[1]}.`);
      if (v.some((x) => x < DP_LIMITS.value[0] || x > DP_LIMITS.value[1]))
        return err(`Values must be between ${DP_LIMITS.value[0]} and ${DP_LIMITS.value[1]}.`);
      if (!(cap >= DP_LIMITS.capacity[0] && cap <= DP_LIMITS.capacity[1]))
        return err(
          `Capacity must be a whole number from ${DP_LIMITS.capacity[0]} to ${DP_LIMITS.capacity[1]}.`,
        );
      return { ...base, weights: w, values: v, capacity: cap };
    }
    case 'coin-change': {
      const coins = parseNumberList(raw.coins, 20);
      const amount = int(raw.amount);
      if (!coins.length) return err('Enter at least one coin value, e.g. 1, 3, 4.');
      if (coins.length > DP_LIMITS.coins)
        return err(`Use at most ${DP_LIMITS.coins} different coins.`);
      if (coins.some((c) => c < DP_LIMITS.coin[0] || c > DP_LIMITS.coin[1]))
        return err(`Coin values must be between ${DP_LIMITS.coin[0]} and ${DP_LIMITS.coin[1]}.`);
      if (!(amount >= DP_LIMITS.amount[0] && amount <= DP_LIMITS.amount[1]))
        return err(
          `Amount must be a whole number from ${DP_LIMITS.amount[0]} to ${DP_LIMITS.amount[1]}.`,
        );
      return { ...base, coins, amount };
    }
    case 'lis': {
      const seq = parseNumberList(raw.seq, 40);
      if (seq.length < DP_LIMITS.seq[0])
        return err('Enter at least two numbers, e.g. 10, 9, 2, 5, 3, 7.');
      if (seq.length > DP_LIMITS.seq[1]) return err(`Use at most ${DP_LIMITS.seq[1]} numbers.`);
      if (seq.some((x) => Math.abs(x) > 999)) return err('Keep numbers between −999 and 999.');
      return { ...base, seq };
    }
    case 'matrix-chain': {
      const dims = parseNumberList(raw.dims, 20);
      const [lo, hi] = DP_LIMITS.dims;
      if (dims.length < lo)
        return err('Enter at least 3 dimensions – that is 2 matrices, e.g. 10, 30, 5.');
      if (dims.length > hi)
        return err(`Use at most ${hi} dimensions (${hi - 1} matrices) so the table fits.`);
      if (dims.some((d) => d < DP_LIMITS.dim[0] || d > DP_LIMITS.dim[1]))
        return err(`Each dimension must be between ${DP_LIMITS.dim[0]} and ${DP_LIMITS.dim[1]}.`);
      return { ...base, dims };
    }
    case 'rod-cutting': {
      const prices = parseNumberList(raw.prices, 20);
      if (prices.length < DP_LIMITS.prices[0])
        return err('Enter at least one price, e.g. 1, 5, 8, 9.');
      if (prices.length > DP_LIMITS.prices[1])
        return err(`Use at most ${DP_LIMITS.prices[1]} prices (the rod length).`);
      if (prices.some((x) => x < DP_LIMITS.price[0] || x > DP_LIMITS.price[1]))
        return err(`Prices must be between ${DP_LIMITS.price[0]} and ${DP_LIMITS.price[1]}.`);
      return { ...base, prices };
    }
    case 'subset-sum': {
      const set = parseNumberList(raw.set, 20);
      const target = int(raw.target);
      const partition = raw.partition;
      if (set.length < DP_LIMITS.set[0])
        return err('Enter at least one number, e.g. 3, 34, 4, 12, 5, 2.');
      if (set.length > DP_LIMITS.set[1]) return err(`Use at most ${DP_LIMITS.set[1]} numbers.`);
      if (set.some((x) => x < DP_LIMITS.setValue[0] || x > DP_LIMITS.setValue[1]))
        return err(
          `Numbers must be between ${DP_LIMITS.setValue[0]} and ${DP_LIMITS.setValue[1]}.`,
        );
      const total = set.reduce((a, b) => a + b, 0);
      if (partition && total % 2 === 0 && total / 2 > DP_LIMITS.target[1])
        return err(
          `For a partition the half-sum must be at most ${DP_LIMITS.target[1]} (yours is ${total / 2}). Use smaller numbers.`,
        );
      if (!partition && !(target >= DP_LIMITS.target[0] && target <= DP_LIMITS.target[1]))
        return err(
          `Target must be a whole number from ${DP_LIMITS.target[0]} to ${DP_LIMITS.target[1]}.`,
        );
      return { ...base, set, target: partition ? base.target : target, partition };
    }
    case 'min-path-sum': {
      const rows = raw.grid
        .split(/[;\n]+/)
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => r.split(/[\s,]+/).map((x) => (/^\d+$/.test(x) ? Number(x) : NaN)));
      const size = DP_LIMITS.gridSize;
      if (!rows.length)
        return err('Enter the grid as rows separated by ";", e.g. 1 3 1; 1 5 1; 4 2 1');
      if (rows.length > size || rows.some((r) => r.length > size))
        return err(`Keep the grid at most ${size} × ${size}.`);
      if (rows.some((r) => r.length !== rows[0].length))
        return err('Every row needs the same number of cells.');
      if (rows.some((r) => r.some((x) => !(x >= DP_LIMITS.cost[0] && x <= DP_LIMITS.cost[1]))))
        return err(
          `Costs must be whole numbers from ${DP_LIMITS.cost[0]} to ${DP_LIMITS.cost[1]}.`,
        );
      return { ...base, grid: rows };
    }
    case 'lps': {
      const a = word(raw.a);
      if (!a) return err('Type a word, e.g. BBABCBCAB.');
      if (!/^[A-Z0-9]+$/.test(a))
        return err('The word may only contain letters and digits (no spaces).');
      if (a.length > DP_LIMITS.str)
        return err(`Keep the word to ${DP_LIMITS.str} characters so the table fits.`);
      return { ...base, a };
    }
    case 'word-break': {
      const text = raw.text.trim().toLowerCase();
      const dict = raw.dict
        .split(/[\s,;]+/)
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean);
      if (!text) return err('Type the text to split, e.g. applepenapple.');
      if (!/^[a-z]+$/.test(text))
        return err(
          'The text may only contain letters, with no spaces – finding the spaces is the puzzle.',
        );
      if (text.length > DP_LIMITS.text) return err(`Keep the text to ${DP_LIMITS.text} letters.`);
      if (!dict.length) return err('Add at least one dictionary word, e.g. apple, pen.');
      if (dict.length > DP_LIMITS.dict)
        return err(`Use at most ${DP_LIMITS.dict} dictionary words.`);
      if (dict.some((w) => !/^[a-z]+$/.test(w)))
        return err('Dictionary words may only contain letters.');
      return { ...base, text, dict };
    }
  }
}
