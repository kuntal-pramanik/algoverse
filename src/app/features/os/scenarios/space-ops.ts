import { InputError } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';

/** "A20" asks for 20 units and calls them A; "-A" gives them back. */
export type SpaceOp =
  | { readonly kind: 'take'; readonly name: string; readonly size: number }
  | { readonly kind: 'free'; readonly name: string };

/** Reads `A20, B5, -A` or throws an {@link InputError}. */
export function parseSpaceOps(
  text: string | undefined,
  what: string,
  maxSize: number,
  maxCount = 14,
): SpaceOp[] {
  const tokens = (text ?? '')
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (!tokens.length) throw new InputError(`Enter some ${what} first, e.g. A5, B3, -A.`);
  if (tokens.length > maxCount)
    throw new InputError(`Please use at most ${maxCount} ${what} so the animation stays readable.`);
  const inUse = new Set<string>();
  return tokens.map((token) => {
    const take = /^([A-Z])(\d{1,4})$/.exec(token);
    if (take) {
      const [, name] = take;
      const size = Number(take[2]);
      if (size < 1 || size > maxSize)
        throw new InputError(`Keep sizes between 1 and ${maxSize} (found ${token}).`);
      if (inUse.has(name))
        throw new InputError(`${name} is already in use. Free it first with -${name}.`);
      inUse.add(name);
      return { kind: 'take', name, size };
    }
    const free = /^-([A-Z])$/.exec(token);
    if (!free)
      throw new InputError(`"${token}" is not clear. Write A5 to ask for 5, or -A to free A.`);
    if (!inUse.delete(free[1]))
      throw new InputError(`-${free[1]} comes before ${free[1]} was requested.`);
    return { kind: 'free', name: free[1] };
  });
}

/** Random requests: some blocks, some of them freed, then more blocks. */
export function randomSpaceOps(rand: () => number, lo: number, hi: number): string {
  const letters = [...'ABCDEFGH'];
  const take = () => `${letters.shift()}${randomInt(rand, lo, hi)}`;
  const first = Array.from({ length: 5 }, take);
  const freed = first.filter((_, i) => i % 2 === randomInt(rand, 0, 1)).map((x) => `-${x[0]}`);
  return [...first, ...freed, take(), take()].join(', ');
}
