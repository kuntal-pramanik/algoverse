import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { parseNumberList } from '../../../../shared/random/seeded-random';
import { DpAlgorithmId, DpInput } from '../../models/dp';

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

/** Algorithm-specific input form with validation and friendly errors. */
@Component({
  selector: 'dp-input',
  templateUrl: './dp-input.html',
  styleUrl: './dp-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DpInputForm {
  readonly algorithm = input.required<DpAlgorithmId>();
  readonly value = input.required<DpInput>();
  readonly apply = output<DpInput>();
  readonly restoreDefaults = output<void>();

  protected readonly L = DP_LIMITS;
  protected readonly n = linkedSignal(() => String(this.value().n));
  protected readonly a = linkedSignal(() => this.value().a);
  protected readonly b = linkedSignal(() => this.value().b);
  protected readonly weights = linkedSignal(() => this.value().weights.join(', '));
  protected readonly values = linkedSignal(() => this.value().values.join(', '));
  protected readonly capacity = linkedSignal(() => String(this.value().capacity));
  protected readonly coins = linkedSignal(() => this.value().coins.join(', '));
  protected readonly amount = linkedSignal(() => String(this.value().amount));
  protected readonly seq = linkedSignal(() => this.value().seq.join(', '));
  protected readonly dims = linkedSignal(() => this.value().dims.join(', '));
  protected readonly prices = linkedSignal(() => this.value().prices.join(', '));
  protected readonly set = linkedSignal(() => this.value().set.join(', '));
  protected readonly target = linkedSignal(() => String(this.value().target));
  protected readonly partition = linkedSignal(() => this.value().partition);
  protected readonly grid = linkedSignal(() =>
    this.value()
      .grid.map((r) => r.join(' '))
      .join('; '),
  );
  protected readonly textIn = linkedSignal(() => this.value().text);
  protected readonly dict = linkedSignal(() => this.value().dict.join(', '));
  protected readonly error = signal('');

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected submit(): void {
    const err = (msg: string) => {
      this.error.set(msg);
      return null;
    };
    const result = this.validate(err);
    if (result) {
      this.error.set('');
      this.apply.emit(result);
    }
  }

  private validate(err: (m: string) => null): DpInput | null {
    const base = this.value();
    const int = (s: string) => (/^\s*-?\d+\s*$/.test(s) ? Number(s) : NaN);
    const word = (s: string) => s.trim().toUpperCase();
    switch (this.algorithm()) {
      case 'fibonacci': {
        const n = int(this.n());
        const [lo, hi] = this.L.fibN;
        if (!(n >= lo && n <= hi)) return err(`n must be a whole number from ${lo} to ${hi}.`);
        return { ...base, n };
      }
      case 'lcs':
      case 'edit-distance': {
        const a = word(this.a());
        const b = word(this.b());
        for (const [label, s] of [
          ['First', a],
          ['Second', b],
        ] as const) {
          if (!s) return err(`${label} word is empty – type some letters.`);
          if (!/^[A-Z0-9]+$/.test(s))
            return err(`${label} word may only contain letters and digits (no spaces).`);
          if (s.length > this.L.str)
            return err(
              `${label} word is too long – keep it to ${this.L.str} characters so the table fits.`,
            );
        }
        return { ...base, a, b };
      }
      case 'knapsack': {
        const w = parseNumberList(this.weights(), 20);
        const v = parseNumberList(this.values(), 20);
        const cap = int(this.capacity());
        if (!w.length) return err('Enter at least one item weight, e.g. 1, 3, 4, 5.');
        if (w.length !== v.length)
          return err(
            `You gave ${w.length} weights but ${v.length} values – every item needs both.`,
          );
        if (w.length > this.L.items)
          return err(`Use at most ${this.L.items} items so the table stays readable.`);
        if (w.some((x) => x < this.L.weight[0] || x > this.L.weight[1]))
          return err(`Weights must be between ${this.L.weight[0]} and ${this.L.weight[1]}.`);
        if (v.some((x) => x < this.L.value[0] || x > this.L.value[1]))
          return err(`Values must be between ${this.L.value[0]} and ${this.L.value[1]}.`);
        if (!(cap >= this.L.capacity[0] && cap <= this.L.capacity[1]))
          return err(
            `Capacity must be a whole number from ${this.L.capacity[0]} to ${this.L.capacity[1]}.`,
          );
        return { ...base, weights: w, values: v, capacity: cap };
      }
      case 'coin-change': {
        const coins = parseNumberList(this.coins(), 20);
        const amount = int(this.amount());
        if (!coins.length) return err('Enter at least one coin value, e.g. 1, 3, 4.');
        if (coins.length > this.L.coins) return err(`Use at most ${this.L.coins} different coins.`);
        if (coins.some((c) => c < this.L.coin[0] || c > this.L.coin[1]))
          return err(`Coin values must be between ${this.L.coin[0]} and ${this.L.coin[1]}.`);
        if (!(amount >= this.L.amount[0] && amount <= this.L.amount[1]))
          return err(
            `Amount must be a whole number from ${this.L.amount[0]} to ${this.L.amount[1]}.`,
          );
        return { ...base, coins, amount };
      }
      case 'lis': {
        const seq = parseNumberList(this.seq(), 40);
        if (seq.length < this.L.seq[0])
          return err('Enter at least two numbers, e.g. 10, 9, 2, 5, 3, 7.');
        if (seq.length > this.L.seq[1]) return err(`Use at most ${this.L.seq[1]} numbers.`);
        if (seq.some((x) => Math.abs(x) > 999)) return err('Keep numbers between −999 and 999.');
        return { ...base, seq };
      }
      case 'matrix-chain': {
        const dims = parseNumberList(this.dims(), 20);
        const [lo, hi] = this.L.dims;
        if (dims.length < lo)
          return err('Enter at least 3 dimensions – that is 2 matrices, e.g. 10, 30, 5.');
        if (dims.length > hi)
          return err(`Use at most ${hi} dimensions (${hi - 1} matrices) so the table fits.`);
        if (dims.some((d) => d < this.L.dim[0] || d > this.L.dim[1]))
          return err(`Each dimension must be between ${this.L.dim[0]} and ${this.L.dim[1]}.`);
        return { ...base, dims };
      }
      case 'rod-cutting': {
        const prices = parseNumberList(this.prices(), 20);
        if (prices.length < this.L.prices[0])
          return err('Enter at least one price, e.g. 1, 5, 8, 9.');
        if (prices.length > this.L.prices[1])
          return err(`Use at most ${this.L.prices[1]} prices (the rod length).`);
        if (prices.some((x) => x < this.L.price[0] || x > this.L.price[1]))
          return err(`Prices must be between ${this.L.price[0]} and ${this.L.price[1]}.`);
        return { ...base, prices };
      }
      case 'subset-sum': {
        const set = parseNumberList(this.set(), 20);
        const target = int(this.target());
        const partition = this.partition();
        if (set.length < this.L.set[0])
          return err('Enter at least one number, e.g. 3, 34, 4, 12, 5, 2.');
        if (set.length > this.L.set[1]) return err(`Use at most ${this.L.set[1]} numbers.`);
        if (set.some((x) => x < this.L.setValue[0] || x > this.L.setValue[1]))
          return err(`Numbers must be between ${this.L.setValue[0]} and ${this.L.setValue[1]}.`);
        const total = set.reduce((a, b) => a + b, 0);
        if (partition && total % 2 === 0 && total / 2 > this.L.target[1])
          return err(
            `For a partition the half-sum must be at most ${this.L.target[1]} (yours is ${total / 2}). Use smaller numbers.`,
          );
        if (!partition && !(target >= this.L.target[0] && target <= this.L.target[1]))
          return err(
            `Target must be a whole number from ${this.L.target[0]} to ${this.L.target[1]}.`,
          );
        return { ...base, set, target: partition ? base.target : target, partition };
      }
      case 'min-path-sum': {
        const rows = this.grid()
          .split(/[;\n]+/)
          .map((r) => r.trim())
          .filter(Boolean)
          .map((r) => r.split(/[\s,]+/).map((x) => (/^\d+$/.test(x) ? Number(x) : NaN)));
        const size = this.L.gridSize;
        if (!rows.length)
          return err('Enter the grid as rows separated by ";", e.g. 1 3 1; 1 5 1; 4 2 1');
        if (rows.length > size || rows.some((r) => r.length > size))
          return err(`Keep the grid at most ${size} × ${size}.`);
        if (rows.some((r) => r.length !== rows[0].length))
          return err('Every row needs the same number of cells.');
        if (rows.some((r) => r.some((x) => !(x >= this.L.cost[0] && x <= this.L.cost[1]))))
          return err(`Costs must be whole numbers from ${this.L.cost[0]} to ${this.L.cost[1]}.`);
        return { ...base, grid: rows };
      }
      case 'lps': {
        const a = word(this.a());
        if (!a) return err('Type a word, e.g. BBABCBCAB.');
        if (!/^[A-Z0-9]+$/.test(a))
          return err('The word may only contain letters and digits (no spaces).');
        if (a.length > this.L.str)
          return err(`Keep the word to ${this.L.str} characters so the table fits.`);
        return { ...base, a };
      }
      case 'word-break': {
        const text = this.textIn().trim().toLowerCase();
        const dict = this.dict()
          .split(/[\s,;]+/)
          .map((w) => w.trim().toLowerCase())
          .filter(Boolean);
        if (!text) return err('Type the text to split, e.g. applepenapple.');
        if (!/^[a-z]+$/.test(text))
          return err(
            'The text may only contain letters, with no spaces – finding the spaces is the puzzle.',
          );
        if (text.length > this.L.text) return err(`Keep the text to ${this.L.text} letters.`);
        if (!dict.length) return err('Add at least one dictionary word, e.g. apple, pen.');
        if (dict.length > this.L.dict) return err(`Use at most ${this.L.dict} dictionary words.`);
        if (dict.some((w) => !/^[a-z]+$/.test(w)))
          return err('Dictionary words may only contain letters.');
        return { ...base, text, dict };
      }
    }
  }
}
