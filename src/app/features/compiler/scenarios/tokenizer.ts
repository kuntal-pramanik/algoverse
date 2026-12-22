import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';
import { CellDatum } from '../../../ui/array-cells/array-cells';
import { LEX_RULES, Token, candidates, choose, visible } from './lexer';

export const SAMPLE_PROGRAMS: readonly string[] = [
  'let x = 10;\nwhile (x >= 2) { x = x - 3; }',
  'if (count <= 9) print count;',
  'let iffy = 1; // not a keyword',
  'total = total + price * 2;',
  'let ok = a != b && b > 0;',
  'let y = (x+1)*(x-1);',
];

const MAX = 60;

export const TOKENIZER: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'tokenizer',
  legend: [
    { state: 'compare', label: 'Rule matches here' },
    { state: 'found', label: 'Chosen match' },
    { state: 'visited', label: 'Already read' },
    { state: 'muted', label: 'Skipped (space, comment)' },
    { state: 'removed', label: 'Not part of the language' },
  ],
  help: `Any text in the small language: let, if, else, while, print, names, numbers, operators like <= and &&, brackets and // comments. At most ${MAX} characters.`,
  fields: [
    {
      id: 'rule',
      label: 'Which match wins',
      kind: 'choice',
      default: 'longest',
      options: [
        { id: 'longest', label: 'Longest match' },
        { id: 'first', label: 'First rule only' },
      ],
    },
    { id: 'source', label: 'Source text', kind: 'text', default: SAMPLE_PROGRAMS[0] },
  ],
  examples: [
    { label: 'Keyword or name?', values: { source: 'let iffy = 1; // not a keyword' } },
    { label: 'Why "first rule" fails', values: { rule: 'first', source: 'if (x <= 9) let iffy;' } },
    { label: 'An unknown character', values: { source: 'let a = b # c;' } },
  ],
  code: (v) => [
    'pos ← 0',
    'while pos < length of the text:',
    '  try every rule at pos',
    v['rule'] === 'first'
      ? '  take the first rule that matches'
      : '  take the longest match (a tie: the earlier rule)',
    '  emit the token, unless it is a space or a comment',
    '  no rule matches: report an error, skip one character',
    'emit the end-of-input token',
  ],
  random: (rand) => ({ source: SAMPLE_PROGRAMS[Math.floor(rand() * SAMPLE_PROGRAMS.length)] }),
  run: (v) => {
    const source = (v['source'] ?? '').replace(/\r/g, '');
    if (!source.trim()) throw new InputError('Type some source text first, e.g. let x = 1;');
    if (source.length > MAX)
      throw new InputError(`Keep the source to at most ${MAX} characters so every step fits.`);
    const longest = v['rule'] !== 'first';

    const tokens: Token[] = [];
    let pos = 0;
    let found: { rule: number; text: string }[] = [];
    let chosen = -1;
    let len = 0;
    let errors = 0;
    const stateOf = (i: number): VisualState => {
      if (i >= pos && i < pos + len) return chosen < 0 ? 'removed' : 'found';
      const tok = tokens.find((t) => i >= t.start && i < t.start + t.text.length);
      if (!tok) return 'default';
      if (tok.kind === 'error') return 'removed';
      return tok.kind === 'space' || tok.kind === 'comment' ? 'muted' : 'visited';
    };
    const kept = () => tokens.filter((t) => t.kind !== 'space' && t.kind !== 'comment');
    const good = () => kept().filter((t) => t.kind !== 'error').length;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'tokens', value: good() },
        { label: 'errors', value: errors },
      ],
      panels: [
        {
          kind: 'cells',
          label: 'source text',
          cells: [...source].map((c, i): CellDatum => ({
            id: i,
            value: visible(c),
            state: stateOf(i),
          })),
          pointers: pos < source.length ? [{ index: pos, label: 'pos', tone: 'active' }] : [],
          size: 34,
        },
        {
          kind: 'cells',
          label: 'rules in priority order (match under each)',
          cells: LEX_RULES.map((r, i): CellDatum => {
            const m = found.find((f) => f.rule === i)?.text.replace(/\n/g, '↵');
            return {
              id: i,
              value: r.short,
              caption: m === undefined ? '–' : m.length > 7 ? m.slice(0, 6) + '…' : m,
              state: i === chosen ? 'found' : m !== undefined ? 'compare' : 'default',
            };
          }),
          size: 58,
        },
        {
          kind: 'cells',
          label: 'tokens for the parser',
          cells: kept().map((tok, i) => ({
            id: i,
            value: tok.text,
            caption: tok.kind,
            state: tok.kind === 'error' ? 'removed' : 'default',
          })),
          size: 52,
        },
      ],
    }));
    const vars = () => ({ pos, tokens: good() });

    t.snap(
      `Goal: cut the text into tokens – the words of the language – so the parser does not have to look at single characters. At each position every rule is tried; ${longest ? 'the longest match wins (maximal munch), so "<=" is one token and "iffy" is a name, not the keyword "if"' : 'here the first rule that matches wins, which shows why real tokenizers prefer the longest match'}.`,
      0,
      vars(),
    );
    while (pos < source.length) {
      found = candidates(source, pos);
      chosen = -1;
      len = 0;
      const here = `"${visible(source[pos])}" at position ${pos}`;
      if (!found.length) {
        len = 1;
        errors++;
        tokens.push({ kind: 'error', text: source[pos], start: pos });
        t.snap(
          `No rule matches ${here}. The tokenizer reports an error and skips this one character, so it can still find the other mistakes in one run.`,
          5,
          vars(),
        );
        pos++;
        len = 0;
        continue;
      }
      const list = found.map((f) => `${LEX_RULES[f.rule].kind} "${f.text}"`).join(', ');
      if (found.length > 1)
        t.snap(
          `At ${here}: ${plural(found.length, 'rule matches', 'rules match')} – ${list}.`,
          2,
          vars(),
        );
      const best = choose(found, longest)!;
      chosen = best.rule;
      len = best.text.length;
      const kind = LEX_RULES[best.rule].kind;
      const why = !longest
        ? `the ${kind} rule comes first in the list`
        : found.length === 1
          ? `it is the only rule that matches at position ${pos}`
          : found.filter((f) => f.text.length === len).length > 1
            ? `"${best.text}" is the longest, and of the equally long matches the ${kind} rule comes first`
            : `"${best.text}" is the longest match (${plural(len, 'character')})`;
      const missed =
        !longest && found.some((f) => f.text.length > len)
          ? ` A longer match was possible ("${found.reduce((a, b) => (b.text.length > a.text.length ? b : a)).text}"), so the text is cut in the wrong place.`
          : '';
      const skip = kind === 'space' || kind === 'comment';
      tokens.push({ kind, text: best.text, start: pos });
      t.snap(
        `Take ${kind} "${best.text.replace(/\n/g, '↵')}": ${why}.${missed} ${skip ? `A ${kind} only separates words, so no token is emitted.` : `Emit it as a token.`} Continue at position ${pos + len}.`,
        skip ? 3 : 4,
        vars(),
      );
      pos += len;
      len = 0;
      found = [];
      chosen = -1;
    }
    tokens.push({ kind: 'end', text: 'EOF', start: source.length });
    const n = good();
    return t.finish(
      `Done: ${plural(source.length, 'character')} became ${plural(n, 'token')} (the last one, EOF, marks the end).${errors ? ` ${plural(errors, 'character was', 'characters were')} not part of the language.` : ''} The parser now works with these tokens only.`,
      6,
      { tokens: n, errors },
    );
  },
};
