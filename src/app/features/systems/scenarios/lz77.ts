import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, cellsPanel, matrixPanel, plural } from '../../../ui/scene-view/scene';

export interface Token {
  readonly offset: number;
  readonly length: number;
  readonly next: string;
}

export function decode(tokens: readonly Token[]): string {
  let out = '';
  for (const t of tokens) {
    for (let left = t.length; left > 0; left--) out += out[out.length - t.offset];
    out += t.next;
  }
  return out;
}

export const LZ77: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'lz77',
  legend: [
    { state: 'visited', label: 'Window (already encoded)' },
    { state: 'found', label: 'Earlier copy' },
    { state: 'active', label: 'Matched text' },
    { state: 'pivot', label: 'Next character' },
  ],
  fields: [
    { id: 'text', label: 'Text', kind: 'text', default: 'abracadabrabra' },
    { id: 'window', label: 'Window size', kind: 'number', default: '10', min: 1, max: 24 },
  ],
  examples: [
    { label: 'Repeats itself', values: { text: 'aaaaaaaaaa' } },
    { label: 'No repeats', values: { text: 'abcdefgh' } },
  ],
  code: () => [
    'i ← 0',
    'while i < n',
    '  find the longest match of text[i…] that starts in the window',
    '  (offset, length) ← how far back, how long (0, 0 if none)',
    '  output (offset, length, text[i + length])',
    '  i ← i + length + 1',
    'decoder: go back offset, copy length characters, add the next one',
  ],
  random: (rand) => {
    const part = () =>
      Array.from({ length: randomInt(rand, 2, 4) }, () => 'abcd'[randomInt(rand, 0, 3)]).join('');
    const [a, b] = [part(), part()];
    return { text: (a + b + a + a + b).slice(0, 24) };
  },
  run: (v) => {
    const s = parseText(v['text'], 'text', 28);
    const W = parseOneInt(v['window'], 'the window', 1, 24);
    const n = s.length;
    const tokens: Token[] = [];
    let marks: Record<number, VisualState> = {};
    let i = 0;
    const label = (x: Token) => `(${x.offset}, ${x.length}, ${x.next || '∅'})`;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'characters', value: n },
        { label: 'tokens', value: tokens.length },
      ],
      panels: [
        {
          ...cellsPanel(
            'text',
            [...s].map((c) => (c === ' ' ? '␣' : c)),
            marks,
            i < n ? [{ index: i, label: 'i', tone: 'active' }] : [],
          ),
          size: 34,
        },
        ...(tokens.length
          ? [
              matrixPanel(
                'output',
                tokens.map((x) => [x.offset, x.length, x.next || '∅']),
                (r) => (r === tokens.length - 1 && i < n ? 'new' : undefined),
                { cols: ['back', 'copy', 'next'], cellSize: 52 },
              ),
            ]
          : []),
      ],
    }));
    t.snap(
      `Goal: make the text shorter without losing anything. Whenever the coming text already appeared in the last ${plural(W, 'character')}, write "go back x, copy y" instead of the letters. ZIP, PNG and gzip are built on this idea.`,
      0,
      { n, window: W },
    );
    while (i < n) {
      const from = Math.max(0, i - W);
      let length = 0;
      let start = -1;
      for (let j = i - 1; j >= from; j--) {
        let k = 0;
        // one character is kept back as "next"; the copy may overlap the current position
        while (i + k < n - 1 && s[j + k] === s[i + k]) k++;
        if (k > length) {
          length = k;
          start = j;
        }
      }
      const token: Token = { offset: length ? i - start : 0, length, next: s[i + length] };
      marks = {};
      for (let j = from; j < i; j++) marks[j] = 'visited';
      for (let k = 0; k < length; k++) {
        marks[i + k] = 'active';
        if (start + k < i) marks[start + k] = 'found';
      }
      marks[i + length] = 'pivot';
      const overlap = length > i - start && length > 0;
      t.snap(
        length
          ? `"${s.slice(i, i + length)}" also starts ${plural(i - start, 'place')} back – the longest match in the window.${overlap ? ' The copy even runs into itself, which works because the decoder writes letter by letter.' : ''}`
          : `"${s[i]}" ${i ? 'does not start any match' : 'is the first character, so the window is empty'}: nothing to copy.`,
        length ? 2 : 3,
        { i, offset: token.offset, length },
      );
      tokens.push(token);
      t.snap(`Output ${label(token)} and move on by ${length + 1}.`, 4, {
        i,
        token: label(token),
      });
      i += length + 1;
    }
    marks = {};
    const back = decode(tokens);
    return t.finish(
      `${plural(n, 'character')} became ${plural(tokens.length, 'token')}: ${tokens.map(label).join(' ')}. Decoding them gives "${back}" again – nothing was lost.${tokens.length === n ? ' Without repetition there is nothing to gain.' : ''}`,
      6,
      { tokens: tokens.length, decoded: back },
    );
  },
};
