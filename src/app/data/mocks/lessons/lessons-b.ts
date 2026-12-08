import { LessonDto } from '../../models/lesson';

/** Lessons for new topics in: strings, math. */
export const LESSONS_B: Readonly<Record<string, LessonDto>> = {
  // ── Strings ───────────────────────────────────────────────
  'naive-match': {
    topicId: 'naive-match',
    concept:
      'Naive pattern matching places the pattern under every possible position of the text and compares character by character. If all characters agree, that position is a match; at the first difference it slides one step right and starts over.',
    analogy:
      'Like checking a stencil against a long wall: you hold it at each spot in turn and see whether it lines up.',
    steps: [
      'Put the pattern under text position s = 0.',
      'Compare P[0] with T[s], P[1] with T[s+1], … until a mismatch or the end of the pattern.',
      'If every character matched, report a match at s.',
      'Slide the pattern one position right and repeat until it no longer fits.',
    ],
    example:
      'T = "ABAB", P = "AB" → s=0: A=A, B=B ✓ → s=1: B≠A ✗ → s=2: A=A, B=B ✓ → matches at 0 and 2.',
    whenToUse: ['Short texts or one-off searches', 'As a baseline to understand smarter matchers'],
    pitfalls: [
      'O(n·m) on texts like "AAAA…AB" – it re-checks the same characters',
      'Off-by-one: the last shift is n − m, not n − 1',
    ],
  },
  kmp: {
    topicId: 'kmp',
    concept:
      'Knuth–Morris–Pratt never moves backwards in the text. It first builds a table lps[] where lps[i] is the length of the longest proper prefix of P[0..i] that is also a suffix. After a mismatch it uses that table to keep the part of the pattern that is already known to match.',
    analogy:
      'Like reading a song lyric you half-know: when a word goes wrong you do not restart the song, you jump back to the last chorus that still fits.',
    steps: [
      'Build lps[] by comparing the pattern with itself.',
      'Scan the text with i and the pattern with j.',
      'On a match, advance both; if j reaches m, report a match and set j = lps[j − 1].',
      'On a mismatch with j > 0, set j = lps[j − 1] and compare again – i stays.',
      'On a mismatch with j = 0, just advance i.',
    ],
    example:
      'P = "ABABC" → lps = [0, 0, 1, 2, 0]. After matching "ABAB" then failing, j falls back to lps[3] = 2 – "AB" is already matched.',
    whenToUse: [
      'Guaranteed linear-time search, e.g. streaming text',
      'Repetitive patterns where the naive method wastes work',
    ],
    pitfalls: [
      'lps uses proper prefixes – lps[0] is always 0',
      'Moving i back on a mismatch breaks the O(n) guarantee',
    ],
  },
  'rabin-karp': {
    topicId: 'rabin-karp',
    concept:
      "Rabin-Karp turns each window of the text into a number (a hash) and compares it with the hash of the pattern. Only when the two numbers are equal does it compare the actual characters. The next window's hash is computed from the previous one in constant time.",
    analogy:
      'Like comparing parcels by weight first: you only open the ones that weigh exactly the same as the one you are looking for.',
    steps: [
      'Pick a base d (e.g. 256) and a prime modulus q.',
      'Compute hash(P) and the hash of the first text window.',
      'If the hashes are equal, compare the characters to confirm.',
      'Roll the hash: remove the leftmost character, shift, add the next character, all mod q.',
      'Repeat for every window.',
    ],
    example:
      'd = 10, q = 13, digits "31415", P = "14": hash(P) = 14 mod 13 = 1. Window "31" → 31 mod 13 = 5; roll to "14" → (10·(31 − 3·10) + 4) mod 13 = 1 → hashes equal → verify → match.',
    whenToUse: [
      'Searching for many patterns at once (compare against a set of hashes)',
      'Plagiarism / duplicate-substring detection',
    ],
    pitfalls: [
      'Hash collisions ("spurious hits") – always verify the characters',
      'A tiny or non-prime q causes many collisions; forget the mod and numbers overflow',
    ],
  },
  'boyer-moore': {
    topicId: 'boyer-moore',
    concept:
      'Boyer-Moore compares the pattern from right to left. When a character in the text does not match, it looks up where that character last appears in the pattern and slides the pattern so they line up – often skipping many positions at once.',
    analogy:
      'Like scanning a crossword answer from the end: if the last letter is a "Z" and your word has no Z, you can skip the whole word length.',
    steps: [
      'Pre-compute last[c] = last index of each character c in the pattern (−1 if absent).',
      'Align the pattern at shift s and compare from its last character backwards.',
      'If all characters match, report a match.',
      'On a mismatch at j with text character c, shift by max(1, j − last[c]).',
      'Repeat while the pattern still fits.',
    ],
    example:
      'T = "ABCDXABC", P = "ABC": match at 0; the next text char D is not in P → jump 3 − (−1) = 4; at s = 4, C ≠ B and last[B] = 1 → shift 2 − 1 = 1 → match at 5.',
    whenToUse: [
      'Long texts and longer patterns over large alphabets (e.g. English text)',
      'Text editors\' "find" features',
    ],
    pitfalls: [
      'The bad-character rule alone can still be O(n·m) on repetitive input',
      'Always shift by at least 1, or the loop never ends',
    ],
  },
  'z-algorithm': {
    topicId: 'z-algorithm',
    concept:
      "The Z-algorithm builds an array Z where Z[i] is the length of the longest substring starting at i that equals a prefix of the string. Gluing pattern + '$' + text together, every position with Z[i] = m is a match. A window called the Z-box lets it reuse earlier results.",
    analogy:
      'Like reading a book that quotes its own opening line: once you have spotted a quoted section, you already know what the next few words will be.',
    steps: [
      "Build S = P + '$' + T ('$' appears nowhere else).",
      'Keep a Z-box [l, r) – the rightmost segment known to match a prefix.',
      'For i inside the box, start Z[i] from min(r − i, Z[i − l]).',
      'Extend Z[i] by comparing characters, and move the box if it reaches further right.',
      'Every i with Z[i] = m is a match at i − m − 1 in the text.',
    ],
    example:
      'P = "AB", T = "ABAB" → S = "AB$ABAB", Z = [–, 0, 0, 2, 0, 2, 0] → Z = 2 at i = 3 and 5 → matches at 0 and 2.',
    whenToUse: [
      'Linear-time pattern search that is simple to code',
      'Problems about repeated prefixes (periods, compression)',
    ],
    pitfalls: [
      'The separator must not appear in the pattern or text',
      'Forgetting to cap Z[i] at r − i when reusing the box',
    ],
  },
  manacher: {
    topicId: 'manacher',
    concept:
      "Manacher's algorithm finds the longest palindromic substring in linear time. It inserts '#' between characters so every palindrome has a single centre, then records the radius P[i] of the palindrome around each position, mirroring radii it already knows.",
    analogy:
      'Like a mirror image: inside a big symmetric picture, the left half tells you exactly what the right half looks like.',
    steps: [
      'Transform s into t = #s₀#s₁#…#.',
      'Track C and R: the centre and right edge of the palindrome reaching furthest right.',
      'For each i, if i < R start P[i] from min(R − i, P[mirror]) where mirror = 2C − i.',
      'Expand around i while the characters on both sides match.',
      'If the palindrome passes R, make i the new centre. The largest P[i] is the answer.',
    ],
    example:
      's = "ABA" → t = "#A#B#A#"; at i = 3 (B) the radius grows to 3 → longest palindrome "ABA" (length 3).',
    whenToUse: [
      'Longest palindromic substring in O(n)',
      'Counting all palindromic substrings quickly',
    ],
    pitfalls: [
      'Mixing up indices in t and in the original string (start = (centre − radius) / 2)',
      'Forgetting the bounds check while expanding',
    ],
  },

  // ── Math & Bits ───────────────────────────────────────────
  sieve: {
    topicId: 'sieve',
    concept:
      'The Sieve of Eratosthenes lists all primes up to n. Starting from 2, every number that is not yet crossed out is prime, and all of its multiples are crossed out. When p·p exceeds n, every remaining number is prime.',
    analogy:
      'Like a kitchen sieve: shake out the multiples of 2, then of 3, then of 5 – only the primes stay in the mesh.',
    steps: [
      'Write the numbers 2…n, all unmarked.',
      'Take the smallest unmarked number p – it is prime.',
      'Cross out p², p² + p, p² + 2p, … up to n.',
      'Move to the next unmarked number and repeat while p·p ≤ n.',
      'Everything left unmarked is prime.',
    ],
    example:
      'n = 20: cross out 4, 6, …, 20 (p = 2), then 9, 15 (p = 3); 5² = 25 > 20 → primes 2, 3, 5, 7, 11, 13, 17, 19.',
    whenToUse: [
      'Many prime checks or factorisations up to a limit',
      'Pre-computing smallest prime factors',
    ],
    pitfalls: [
      'Starting each pass at 2p instead of p² works but wastes time',
      'Needs O(n) memory – too big for n in the billions',
    ],
  },
  gcd: {
    topicId: 'gcd',
    concept:
      'The greatest common divisor of a and b is the largest number dividing both. Euclid noticed that gcd(a, b) = gcd(b, a mod b), so you keep replacing the pair with (b, remainder) until the remainder is 0. The extended version also finds x, y with a·x + b·y = gcd.',
    analogy:
      'Like tiling a 240 × 46 floor with the largest square tiles possible: cut off squares of the shorter side until nothing is left over.',
    steps: [
      'Divide a by b: a = q·b + r.',
      'Replace (a, b) with (b, r).',
      'Repeat until r = 0; the last non-zero remainder is the gcd.',
      'Track x, y alongside: new = old − q·previous.',
      'lcm(a, b) = a / gcd × b.',
    ],
    example:
      'gcd(48, 18): 48 = 2·18 + 12 → 18 = 1·12 + 6 → 12 = 2·6 + 0 → gcd = 6, lcm = 48 / 6 × 18 = 144.',
    whenToUse: [
      'Simplifying fractions, LCM of schedules',
      'Modular inverses in cryptography (extended Euclid)',
    ],
    pitfalls: [
      'Computing a × b before dividing can overflow – divide first',
      'gcd(0, 0) is undefined; handle zero inputs explicitly',
    ],
  },
  'fast-power': {
    topicId: 'fast-power',
    concept:
      'Fast exponentiation computes aⁿ (usually mod m) in O(log n) multiplications. Write n in binary: aⁿ is the product of a^(2^k) for every 1-bit k, and each a^(2^k) is just the square of the previous one.',
    analogy:
      'Like folding paper: each fold doubles the thickness, so a few folds reach a huge number.',
    steps: [
      'Start with result = 1 and base = a mod m.',
      'Look at the lowest bit of n: if it is 1, multiply result by base.',
      'Square the base (it now equals a^(2^(k+1))).',
      'Halve n (drop the lowest bit) and repeat until n = 0.',
    ],
    example: '3^13 mod 1000: 13 = 1101₂ → result = 3 · 3⁴ · 3⁸ = 3 · 81 · 6561 → mod 1000 = 323.',
    whenToUse: [
      'Modular arithmetic in cryptography (RSA)',
      'Matrix powers, e.g. Fibonacci in O(log n)',
    ],
    pitfalls: [
      'Products overflow 64-bit integers – reduce mod m after each multiply (or use BigInt)',
      'a⁰ = 1 must be handled',
    ],
  },
  bits: {
    topicId: 'bits',
    concept:
      'Computers store numbers as bits, and bitwise operators work on every bit position at once: AND, OR, XOR, NOT and shifts. Small tricks with them set, clear or toggle a bit, count 1-bits and test for powers of two in constant time.',
    analogy:
      'Like a row of light switches: masks decide which switches you touch, AND/OR/XOR decide what happens to them.',
    steps: [
      'Write each number in binary, aligned by bit position.',
      'AND keeps 1s present in both; OR keeps 1s present in either; XOR keeps 1s where they differ.',
      'Shifting left by k multiplies by 2ᵏ; shifting right divides by 2ᵏ.',
      'A mask 1 << k selects bit k: OR sets it, AND with ~mask clears it, XOR toggles it.',
      'x & (x − 1) removes the lowest 1-bit – the basis of popcount and the power-of-two test.',
    ],
    example:
      '12 & 10 = 1100 & 1010 = 1000 = 8; 12 | 10 = 1110 = 14; 12 ^ 10 = 0110 = 6; 12 & 11 = 8 ≠ 0 → 12 is not a power of two.',
    whenToUse: [
      'Flags and permission sets packed into one integer',
      'Fast arithmetic tricks, subsets as bitmasks, hashing',
    ],
    pitfalls: [
      'Operator precedence: write (x & mask) == 0 with brackets',
      'Signed numbers: >> keeps the sign bit, and ~x is negative for signed types',
    ],
  },
  'base-conversion': {
    topicId: 'base-conversion',
    concept:
      'A number looks different in each base but its value is the same. To read a number, add up digit × base^position. To write a value in a new base, divide by the base repeatedly – the remainders are the digits, from right to left.',
    analogy:
      'Like changing money into coins of a single size: count how many full stacks you get, and the leftovers are the next digit.',
    steps: [
      'Expand the input: value = Σ digit · base^position.',
      'Divide the value by the target base; the remainder is the rightmost new digit.',
      'Continue with the quotient until it becomes 0.',
      'Read the remainders from last to first.',
    ],
    example:
      '13 → base 2: 13 = 6·2 + 1, 6 = 3·2 + 0, 3 = 1·2 + 1, 1 = 0·2 + 1 → read upwards: 1101₂.',
    whenToUse: [
      'Binary / hex for low-level programming and colours',
      'Understanding how computers store numbers',
    ],
    pitfalls: [
      'Reading the remainders top-down gives the digits reversed',
      'Digits must be smaller than the base (no "2" in binary)',
    ],
  },
};
