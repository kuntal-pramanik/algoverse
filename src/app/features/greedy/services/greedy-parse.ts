import { Activity, CoinInput, Job, KnapsackInput, KnapsackItem, Parsed } from '../models/greedy';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Splits "a, b; c\n d" into trimmed non-empty chunks. */
const chunks = (text: string): string[] =>
  text
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const fail = <T>(error: string): Parsed<T> => ({ ok: false, error });

/** `A 1-4, B 3-5` (names optional) → activities. */
export function parseActivities(text: string): Parsed<Activity[]> {
  const parts = chunks(text);
  if (parts.length < 2) return fail('Enter at least two activities, e.g. "A 1-4, B 3-5".');
  if (parts.length > 14)
    return fail('Please keep it to 14 activities or fewer so the timeline stays readable.');
  const out: Activity[] = [];
  for (const [i, p] of parts.entries()) {
    const m = /^(?:([A-Za-z][\w]{0,11})\s*[:=]?\s*)?(\d+)\s*[-–]\s*(\d+)$/.exec(p);
    if (!m) return fail(`"${p}" is not understood – use "name start-end", e.g. "A 1-4".`);
    const start = Number(m[2]);
    const end = Number(m[3]);
    if (end <= start) return fail(`"${p}": an activity must finish after it starts.`);
    if (end > 48) return fail(`"${p}": please keep times between 0 and 48.`);
    const id = m[1] ?? LETTERS[i] ?? `T${i}`;
    if (out.some((a) => a.id === id))
      return fail(`The name "${id}" is used twice – names must be unique.`);
    out.push({ id, start, end });
  }
  return { ok: true, value: out };
}

/** `A=10/60, 20/100` (weight/value, names optional) + capacity → knapsack input. */
export function parseKnapsack(text: string, capacity: number): Parsed<KnapsackInput> {
  const parts = chunks(text);
  if (!parts.length) return fail('Enter at least one item as weight/value, e.g. "10/60, 20/100".');
  if (parts.length > 10) return fail('Please use at most 10 items.');
  if (!Number.isFinite(capacity) || capacity < 1 || capacity > 500)
    return fail('Capacity must be a number between 1 and 500.');
  const items: KnapsackItem[] = [];
  for (const [i, p] of parts.entries()) {
    const m = /^(?:([A-Za-z][\w]{0,11})\s*[:=]\s*)?(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(p);
    if (!m)
      return fail(
        `"${p}" is not understood – write items as weight/value, e.g. "10/60" or "A=10/60".`,
      );
    const weight = Number(m[2]);
    const value = Number(m[3]);
    if (weight <= 0 || weight > 500)
      return fail(`"${p}": weight must be between 0 and 500 (exclusive of 0).`);
    if (value > 10_000) return fail(`"${p}": please keep values ≤ 10 000.`);
    const id = m[1] ?? LETTERS[i];
    if (items.some((x) => x.id === id)) return fail(`The name "${id}" is used twice.`);
    items.push({ id, weight, value });
  }
  return { ok: true, value: { items, capacity } };
}

/** Free text for Huffman coding. */
export function parseHuffmanText(text: string): Parsed<string> {
  const clean = text.replace(/\r?\n/g, ' ');
  if (!clean.length) return fail('Type some text to compress, e.g. "abracadabra".');
  if (clean.length > 60) return fail('Please keep the text to 60 characters or fewer.');
  if (new Set(clean).size > 14)
    return fail('Please use at most 14 distinct characters so the tree fits on screen.');
  return { ok: true, value: clean };
}

/** `J1 2 100, J2 1 19` (name deadline profit; name optional) → jobs. */
export function parseJobs(text: string): Parsed<Job[]> {
  const parts = chunks(text);
  if (!parts.length) return fail('Enter jobs as "name deadline profit", e.g. "J1 2 100, J2 1 19".');
  if (parts.length > 12) return fail('Please use at most 12 jobs.');
  const jobs: Job[] = [];
  for (const [i, p] of parts.entries()) {
    const m = /^(?:([A-Za-z][\w]{0,11})\s+)?(\d+)\s+(\d+)$/.exec(p);
    if (!m) return fail(`"${p}" is not understood – use "name deadline profit", e.g. "J1 2 100".`);
    const deadline = Number(m[2]);
    const profit = Number(m[3]);
    if (deadline < 1 || deadline > 10) return fail(`"${p}": deadlines must be between 1 and 10.`);
    if (profit > 10_000) return fail(`"${p}": please keep profits ≤ 10 000.`);
    const id = m[1] ?? `J${i + 1}`;
    if (jobs.some((j) => j.id === id)) return fail(`The name "${id}" is used twice.`);
    jobs.push({ id, deadline, profit });
  }
  return { ok: true, value: jobs };
}

/** `1, 5, 10, 25` + amount → coin input. */
export function parseCoins(text: string, amount: number): Parsed<CoinInput> {
  const raw = text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number);
  if (!raw.length || raw.some((c) => !Number.isInteger(c) || c < 1 || c > 500))
    return fail('Coins must be whole numbers between 1 and 500, e.g. "1, 5, 10, 25".');
  const coins = [...new Set(raw)];
  if (coins.length > 8) return fail('Please use at most 8 different coins.');
  if (!Number.isInteger(amount) || amount < 1 || amount > 999)
    return fail('The amount must be a whole number between 1 and 999.');
  return { ok: true, value: { coins, amount } };
}
