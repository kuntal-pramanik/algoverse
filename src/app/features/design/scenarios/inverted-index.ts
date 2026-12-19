import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  ScenePanel,
  SceneTracer,
  cellsPanel,
  matrixPanel,
  plural,
} from '../../../ui/scene-view/scene';

type Mode = 'and' | 'or';

export const STOP_WORDS: ReadonlySet<string> = new Set(
  'a an and are as at be but by for from in is it its of on or the this that to was were with'.split(
    ' ',
  ),
);
const MAX_DOCS = 6;
const MAX_WORDS = 12;
const MAX_TERMS = 40;
const MAX_QUERY = 4;

const CODE: Record<Mode, readonly string[]> = {
  and: [
    'for each document: lower-case it, split it into words, drop stop words',
    'for each word w at position p: add (document, p) to postings[w]',
    'look up the posting list of every query word',
    'AND: start with the shortest list; walk two sorted lists with pointers i and j',
    '  same document → keep it, move both; otherwise move the pointer at the smaller id',
    'score(d) = Σ tf(w, d) × log10(N / df(w))',
    'return the matching documents, highest score first',
  ],
  or: [
    'for each document: lower-case it, split it into words, drop stop words',
    'for each word w at position p: add (document, p) to postings[w]',
    'look up the posting list of every query word',
    'OR: walk two sorted lists with pointers i and j',
    '  take the smaller id (once if both are equal) and move past it',
    'score(d) = Σ tf(w, d) × log10(N / df(w))',
    'return the matching documents, highest score first',
  ],
};

/** Lower-case words of a text, numbered from 1, with stop words dropped. */
export function tokenize(text: string): { word: string; pos: number; stop: boolean }[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((word, i) => ({
    word,
    pos: i + 1,
    stop: STOP_WORDS.has(word),
  }));
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export const INVERTED_INDEX: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'inverted-index',
  legend: [
    { state: 'active', label: 'Word or entry being handled' },
    { state: 'visited', label: 'Word occurs in this document' },
    { state: 'compare', label: 'Pointers compare these ids' },
    { state: 'found', label: 'Match / result' },
    { state: 'muted', label: 'Stop word, dropped' },
  ],
  fields: [
    {
      id: 'mode',
      label: 'Query',
      kind: 'choice',
      default: 'and',
      options: [
        { id: 'and', label: 'AND (all words)' },
        { id: 'or', label: 'OR (any word)' },
      ],
    },
    {
      id: 'docs',
      label: 'Documents (separated by |)',
      kind: 'text',
      default:
        'The cat sat on the mat | A dog chased the cat and the cat ran | The dog and the cat played in the garden | Birds sing in the morning | The lazy dog slept on the mat, dog tired',
    },
    { id: 'query', label: 'Search words', kind: 'text', default: 'dog cat' },
  ],
  examples: [
    {
      label: 'Any word (OR)',
      values: { mode: 'or', query: 'mat birds' },
    },
    {
      label: 'Recipes',
      values: {
        mode: 'and',
        docs: 'Tomato soup with basil | Basil pesto pasta | Tomato and basil pasta bake | Lemon cake | Pasta with tomato sauce and more tomato',
        query: 'tomato pasta',
      },
    },
  ],
  help: 'Up to 6 short documents. Stop words such as "the", "a" and "on" are too common to help and are left out of the index.',
  code: (v) => CODE[mode(v['mode'])],
  random: (rand, v) => {
    const words = ['cat', 'dog', 'mat', 'sun', 'tree', 'bird', 'fish', 'park', 'ball', 'rain'];
    const docs = Array.from(
      { length: randomInt(rand, 3, 6) },
      () =>
        Array.from({ length: randomInt(rand, 2, 6) }, () =>
          rand() < 0.25 ? 'the' : words[randomInt(rand, 0, words.length - 1)],
        ).join(' ') + ` ${words[randomInt(rand, 0, words.length - 1)]}`,
    );
    return {
      ...v,
      docs: docs.join(' | '),
      query: `${words[randomInt(rand, 0, 4)]} ${words[randomInt(rand, 0, 4)]}`,
    };
  },
  run: (v) => {
    const m = mode(v['mode']);
    const texts = parseText(v['docs'], 'documents', 500)
      .split('|')
      .map((d) => d.trim());
    if (texts.length > MAX_DOCS)
      throw new InputError(`Please use at most ${MAX_DOCS} documents so the index stays readable.`);
    const docs = texts.map((text, i) => {
      if (!text) throw new InputError(`Document ${i + 1} is empty – remove the extra "|".`);
      const tokens = tokenize(text);
      if (tokens.length > MAX_WORDS)
        throw new InputError(
          `Keep every document to at most ${MAX_WORDS} words (document ${i + 1} has ${tokens.length}).`,
        );
      if (!tokens.some((tk) => !tk.stop))
        throw new InputError(`Document ${i + 1} has no words left once stop words are dropped.`);
      return { text, tokens };
    });
    const queryWords = [
      ...new Set(
        tokenize(parseText(v['query'], 'search words', 60))
          .filter((tk) => !tk.stop)
          .map((tk) => tk.word),
      ),
    ];
    if (!queryWords.length)
      throw new InputError(
        'The search has only stop words (like "the" or "and"); type a real word.',
      );
    if (queryWords.length > MAX_QUERY)
      throw new InputError(`Please search for at most ${MAX_QUERY} different words.`);
    const N = docs.length;

    // postings[w] = [doc, positions][] in document order
    const postings = new Map<string, { doc: number; pos: number[] }[]>();
    let built = -1; // documents indexed so far
    let docFocus = -1;
    let wordFocus = '';
    let lists: { label: string; ids: number[]; i: number; mark: number[] }[] = [];
    let result: number[] = [];
    let scores: { doc: number; score: number }[] = [];
    let comparisons = 0;

    const vocab = () => [...postings.keys()].sort();
    const t = new SceneTracer(() => {
      const words = vocab();
      const panels: ScenePanel[] = [];
      if (docFocus >= 0) {
        const tokens = docs[docFocus].tokens;
        panels.push(
          cellsPanel(
            `document ${docFocus + 1}, word by word`,
            tokens.map((tk) => tk.word),
            Object.fromEntries(
              tokens.map((tk, i): [number, VisualState] => [
                i,
                tk.stop ? 'muted' : tk.word === wordFocus ? 'active' : 'visited',
              ]),
            ),
            [],
            tokens.map((tk) => `p${tk.pos}`),
          ),
        );
      }
      if (words.length)
        panels.push(
          matrixPanel(
            'inverted index: word → positions in each document',
            words.map((w) => [
              ...Array.from({ length: N }, (_, d) =>
                (postings.get(w)!.find((p) => p.doc === d)?.pos ?? []).join(','),
              ),
              postings.get(w)!.length,
            ]),
            (r, c) => {
              const w = words[r];
              const has = c < N && postings.get(w)!.some((p) => p.doc === c);
              if (c === N) return queryWords.includes(w) && built >= N ? 'active' : undefined;
              if (!has) return undefined;
              if (result.includes(c) && queryWords.includes(w)) return 'found';
              return w === wordFocus
                ? 'active'
                : queryWords.includes(w) && built >= N
                  ? 'frontier'
                  : 'visited';
            },
            {
              rows: words,
              cols: [...Array.from({ length: N }, (_, d) => `D${d + 1}`), 'df'],
            },
          ),
        );
      for (const l of lists)
        panels.push(
          cellsPanel(
            l.label,
            l.ids.length ? l.ids.map((d) => `D${d + 1}`) : ['∅'],
            Object.fromEntries(
              l.ids.map((d, k): [number, VisualState | undefined] => [
                k,
                l.mark.includes(d)
                  ? 'found'
                  : k === l.i
                    ? 'compare'
                    : k < l.i
                      ? 'muted'
                      : undefined,
              ]),
            ),
            l.i >= 0 && l.i < l.ids.length ? [{ index: l.i, label: 'here', tone: 'compare' }] : [],
          ),
        );
      if (scores.length)
        panels.push({
          kind: 'bars',
          label: 'TF-IDF score per result',
          bars: scores.map((s, k) => ({
            id: s.doc,
            value: r3(s.score),
            caption: `D${s.doc + 1}`,
            state: k === 0 ? 'found' : 'visited',
          })),
        });
      return {
        chips: [
          { label: 'documents', value: N },
          { label: 'words in index', value: words.length },
          { label: 'comparisons', value: comparisons },
        ],
        panels: panels.length ? panels : [cellsPanel('query', queryWords)],
      };
    });

    t.snap(
      `Goal: find which of the ${plural(N, 'document')} contain ${queryWords.map((w) => `"${w}"`).join(m === 'and' ? ' and ' : ' or ')} without reading every document again for every search. An inverted index works like the index at the back of a book: for every word it keeps the list of documents (and positions) where the word appears.`,
      -1,
      { documents: N, query: queryWords.join(' ') },
    );

    // build
    for (let d = 0; d < N; d++) {
      docFocus = d;
      wordFocus = '';
      const { tokens } = docs[d];
      const stops = tokens.filter((tk) => tk.stop).map((tk) => tk.word);
      const kept = tokens.filter((tk) => !tk.stop);
      t.snap(
        `Document ${d + 1}: "${docs[d].text}" is lower-cased and split into ${plural(tokens.length, 'word')}. ${stops.length ? `The stop ${stops.length === 1 ? 'word' : 'words'} ${[...new Set(stops)].map((s) => `"${s}"`).join(', ')} ${stops.length === 1 ? 'is' : 'are'} dropped: almost every text has them, so they would not help to tell documents apart.` : 'There are no stop words to drop.'}`,
        0,
        { document: d + 1, words: tokens.length, kept: kept.length },
      );
      const fresh: string[] = [];
      for (const tk of kept) {
        let list = postings.get(tk.word);
        if (!list) {
          list = [];
          postings.set(tk.word, list);
          fresh.push(tk.word);
          if (postings.size > MAX_TERMS)
            throw new InputError(
              `The documents have more than ${MAX_TERMS} different words; please shorten them.`,
            );
        }
        const entry = list.find((p) => p.doc === d);
        if (entry) entry.pos.push(tk.pos);
        else list.push({ doc: d, pos: [tk.pos] });
      }
      built = d + 1;
      wordFocus = '';
      t.snap(
        `Each kept word gets (D${d + 1}, position) added to its posting list: ${kept.map((tk) => `${tk.word}@${tk.pos}`).join(', ')}.${fresh.length ? ` New words in the index: ${fresh.join(', ')}.` : ''} Documents are added in id order, so every posting list stays sorted.`,
        1,
        { document: d + 1, 'new words': fresh.length, 'index size': postings.size },
      );
    }
    docFocus = -1;

    // look up
    const found = queryWords.map((w) => ({
      word: w,
      ids: (postings.get(w) ?? []).map((p) => p.doc),
    }));
    t.snap(
      `Look up each search word – one quick hash lookup each, however many documents there are: ${found.map((f) => `${f.word} → ${f.ids.length ? f.ids.map((d) => `D${d + 1}`).join(', ') : 'nothing'}`).join('; ')}. The df column (document frequency) counts the documents that contain each word.`,
      2,
      Object.fromEntries(found.map((f) => [`df(${f.word})`, f.ids.length])),
    );
    if (m === 'and') found.sort((a, b) => a.ids.length - b.ids.length);

    // combine with two pointers
    let acc = found[0].ids;
    let accName = found[0].word;
    for (let q = 1; q < found.length; q++) {
      const other = found[q];
      const a = { label: `list A: ${accName}`, ids: acc, i: 0, mark: [] as number[] };
      const b = { label: `list B: ${other.word}`, ids: other.ids, i: 0, mark: [] as number[] };
      lists = [a, b];
      const out: number[] = [];
      t.snap(
        m === 'and'
          ? `AND ${accName} with ${other.word}. Starting with the shortest list keeps the work small: the result can never be longer than it. Two pointers walk both sorted lists once – about ${acc.length} + ${other.ids.length} steps instead of comparing every pair.`
          : `OR ${accName} with ${other.word}: merge the two sorted lists with two pointers, keeping every id once.`,
        3,
        { A: acc.length, B: other.ids.length },
      );
      while (a.i < a.ids.length || b.i < b.ids.length) {
        const x = a.ids[a.i];
        const y = b.ids[b.i];
        if (m === 'and' && (x === undefined || y === undefined)) break;
        if (x !== undefined && y !== undefined) comparisons++;
        let note: string;
        if (x !== undefined && x === y) {
          out.push(x);
          a.mark.push(x);
          b.mark.push(x);
          note = `D${x + 1} = D${y + 1}: both words are in document ${x + 1}, keep it and move both pointers.`;
          a.i++;
          b.i++;
        } else if (y === undefined || (x !== undefined && x < y)) {
          note =
            y === undefined
              ? `List B is used up; D${x + 1} from list A is ${m === 'or' ? 'kept' : 'skipped'}.`
              : `D${x + 1} < D${y + 1}: ${m === 'and' ? `D${x + 1} cannot be in list B any more (it is sorted), so skip it` : `D${x + 1} is the smaller id, take it`} and move pointer i.`;
          if (m === 'or') {
            out.push(x);
            a.mark.push(x);
          }
          a.i++;
        } else {
          note =
            x === undefined
              ? `List A is used up; D${y + 1} from list B is ${m === 'or' ? 'kept' : 'skipped'}.`
              : `D${x + 1} > D${y + 1}: ${m === 'and' ? `D${y + 1} cannot be in list A any more, so skip it` : `D${y + 1} is the smaller id, take it`} and move pointer j.`;
          if (m === 'or') {
            out.push(y);
            b.mark.push(y);
          }
          b.i++;
        }
        result = [...out];
        t.snap(note, 4, {
          i: a.i,
          j: b.i,
          result: out.map((d) => `D${d + 1}`).join(' ') || '–',
          comparisons,
        });
      }
      if (m === 'and' && (a.i < a.ids.length || b.i < b.ids.length))
        t.snap(
          `One list is used up, so no further document can be in both lists – the rest is skipped without looking.`,
          4,
          { result: out.map((d) => `D${d + 1}`).join(' ') || '–' },
        );
      acc = out;
      accName = `${accName} ${m.toUpperCase()} ${other.word}`;
    }
    lists = [{ label: 'result', ids: acc, i: -1, mark: acc }];
    result = acc;

    // rank
    const idf = new Map(
      queryWords.map((w) => {
        const df = postings.get(w)?.length ?? 0;
        return [w, df ? Math.log10(N / df) : 0];
      }),
    );
    const tf = (w: string, d: number) => postings.get(w)?.find((p) => p.doc === d)?.pos.length ?? 0;
    if (!acc.length) {
      return t.finish(
        `No document contains ${queryWords.map((w) => `"${w}"`).join(m === 'and' ? ' and ' : ' or ')}. The index answered with ${plural(queryWords.length, 'lookup')} and ${plural(comparisons, 'comparison')}, without reading any document.`,
        6,
        { results: 0, comparisons, order: '' },
      );
    }
    t.snap(
      `Rank the ${plural(acc.length, 'match', 'matches')} by TF-IDF. tf = how often the word appears in the document (more is better); idf = log10(N / df) is larger for rare words: ${queryWords.map((w) => `idf(${w}) = log10(${N} / ${postings.get(w)?.length ?? 0}) = ${r3(idf.get(w)!)}`).join(', ')}.${queryWords.some((w) => (postings.get(w)?.length ?? 0) === N) ? ' A word in every document gets idf 0: it tells nothing apart.' : ''}`,
      5,
      Object.fromEntries(queryWords.map((w) => [`idf(${w})`, r3(idf.get(w)!)])),
    );
    for (const d of acc) {
      const score = queryWords.reduce((s, w) => s + tf(w, d) * idf.get(w)!, 0);
      scores = [...scores, { doc: d, score }].sort((p, q) => q.score - p.score || p.doc - q.doc);
      t.snap(
        `score(D${d + 1}) = ${queryWords.map((w) => `${tf(w, d)} × ${r3(idf.get(w)!)}`).join(' + ')} = ${r3(score)}.`,
        5,
        { document: d + 1, score: r3(score) },
      );
    }
    const order = scores.map((s) => `D${s.doc + 1}`);
    return t.finish(
      `Results, best first: ${scores.map((s) => `D${s.doc + 1} (${r3(s.score)})`).join(', ')}. The search used ${plural(queryWords.length, 'lookup')} and ${plural(comparisons, 'comparison')} of document ids and never read the documents themselves.`,
      6,
      { results: acc.length, comparisons, order: order.join(' ') },
    );
  },
};

function mode(text: string | undefined): Mode {
  return text === 'or' ? 'or' : 'and';
}
