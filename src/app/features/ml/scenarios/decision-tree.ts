import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt, parseText } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import {
  SceneTracer,
  cellsPanel,
  matrixPanel,
  plural,
  treePanel,
} from '../../../ui/scene-view/scene';
import { fmt } from './numbers';

const CODE = [
  'build(rows, depth):',
  '  if all rows have the same class, or depth = max, or no question is left: leaf = majority class',
  '  for every attribute: split the rows by its value',
  '    gain = impurity(rows) − Σ (share of rows) · impurity(part)',
  '  ask the attribute with the largest gain (stop if the gain is 0)',
  '  build(part, depth + 1) for every value',
  'predict: follow the answers from the root down to a leaf',
];

export interface Dataset {
  readonly attrs: readonly string[];
  readonly target: string;
  readonly rows: readonly (readonly string[])[];
  readonly classes: readonly string[];
}

export const PLAY_TENNIS = [
  'outlook,humidity,wind,play',
  'sunny,high,weak,no',
  'sunny,high,strong,no',
  'overcast,high,weak,yes',
  'rain,high,weak,yes',
  'rain,normal,weak,yes',
  'rain,normal,strong,no',
  'overcast,normal,strong,yes',
  'sunny,high,weak,no',
  'sunny,normal,weak,yes',
  'rain,normal,weak,yes',
  'sunny,normal,strong,yes',
  'overcast,high,strong,yes',
  'overcast,normal,weak,yes',
  'rain,high,strong,no',
].join('; ');

/** Reads `a,b,class; x,y,yes; …` – a header row, then the examples; the last column is the class. */
export function parseDataset(text: string | undefined): Dataset {
  const t = parseText(text, 'table', 700);
  const lines = t
    .split(/[;\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/\s*,\s*/));
  if (lines.length < 5)
    throw new InputError(
      'Write a header row and at least 4 example rows, separated by semicolons.',
    );
  if (lines.length > 21) throw new InputError('Please use at most 20 example rows.');
  const [header, ...rows] = lines;
  if (header.length < 2 || header.length > 6)
    throw new InputError('Use 1 to 5 attribute columns plus the class column at the end.');
  for (const cell of lines.flat())
    if (!/^[a-z0-9_-]{1,10}$/i.test(cell))
      throw new InputError(`"${cell}" is not a short word (letters, digits, - or _, at most 10).`);
  if (new Set(header).size < header.length)
    throw new InputError('Every column needs its own name.');
  rows.forEach((r, i) => {
    if (r.length !== header.length)
      throw new InputError(`Row ${i + 1} has ${r.length} values; the header has ${header.length}.`);
  });
  const lower = rows.map((r) => r.map((c) => c.toLowerCase()));
  const classes = [...new Set(lower.map((r) => r[r.length - 1]))];
  if (classes.length > 4) throw new InputError('Please use at most 4 different classes.');
  return { attrs: header.slice(0, -1), target: header[header.length - 1], rows: lower, classes };
}

const log2 = (x: number) => Math.log(x) / Math.log(2);

/** Gini impurity or entropy of the class column of `rows`. */
export function impurity(rows: readonly (readonly string[])[], criterion: string): number {
  if (!rows.length) return 0;
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r[r.length - 1], (counts.get(r[r.length - 1]) ?? 0) + 1);
  let s = 0;
  for (const c of counts.values()) {
    const p = c / rows.length;
    s += criterion === 'entropy' ? -p * log2(p) : p * p;
  }
  return criterion === 'entropy' ? s : 1 - s;
}

/** Rows grouped by the value of column `a`, in order of first appearance. */
export function split(rows: readonly (readonly string[])[], a: number) {
  const parts = new Map<string, (readonly string[])[]>();
  for (const r of rows) {
    if (!parts.has(r[a])) parts.set(r[a], []);
    parts.get(r[a])!.push(r);
  }
  return parts;
}

export function gainOf(rows: readonly (readonly string[])[], a: number, criterion: string) {
  const parts = split(rows, a);
  const after = [...parts.values()].reduce(
    (s, p) => s + (p.length / rows.length) * impurity(p, criterion),
    0,
  );
  return { parts, after, gain: impurity(rows, criterion) - after };
}

export interface TreeNode {
  readonly id: string;
  readonly rows: readonly (readonly string[])[];
  /** Asked attribute (column index), or undefined for a leaf / a node not built yet. */
  attr?: number;
  leaf?: string;
  children: { value: string; node: TreeNode }[];
}

const countText = (rows: readonly (readonly string[])[], classes: readonly string[]) =>
  classes
    .map((c) => [c, rows.filter((r) => r[r.length - 1] === c).length] as const)
    .filter(([, n]) => n)
    .map(([c, n]) => `${n} ${c}`)
    .join(', ');

const majority = (rows: readonly (readonly string[])[], classes: readonly string[]) =>
  classes.reduce(
    (best, c) =>
      rows.filter((r) => r[r.length - 1] === c).length >
      rows.filter((r) => r[r.length - 1] === best).length
        ? c
        : best,
    classes[0],
  );

/** Follows the answers; an unseen value falls back to the majority of that node. */
export function predict(n: TreeNode, row: readonly string[], classes: readonly string[]): string {
  if (n.leaf !== undefined) return n.leaf;
  const child = n.children.find((c) => c.value === row[n.attr!]);
  return child ? predict(child.node, row, classes) : majority(n.rows, classes);
}

export const DECISION_TREE: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'decision-tree',
  legend: [
    { state: 'active', label: 'Node being split / its rows' },
    { state: 'compare', label: 'Attribute being tried' },
    { state: 'found', label: 'Best question so far' },
    { state: 'sorted', label: 'Pure leaf' },
    { state: 'swap', label: 'Mixed leaf (some rows wrong)' },
    { state: 'frontier', label: 'Not built yet' },
  ],
  fields: [
    {
      id: 'criterion',
      label: 'Impurity',
      kind: 'choice',
      default: 'gini',
      options: [
        { id: 'gini', label: 'Gini' },
        { id: 'entropy', label: 'Entropy' },
      ],
    },
    {
      id: 'data',
      label: 'Table (header first; last column = class)',
      kind: 'text',
      default: PLAY_TENNIS,
    },
    { id: 'depth', label: 'Maximum depth', kind: 'number', default: '3', min: 1, max: 4 },
  ],
  examples: [
    { label: 'Depth 1: a single question', values: { depth: '1' } },
    {
      label: 'Noisy data: a leaf stays mixed',
      values: {
        data: 'size,colour,fruit; big,red,apple; small,red,cherry; big,green,apple; small,green,grape; small,red,cherry; big,red,apple; small,green,grape; small,red,grape',
      },
    },
  ],
  help: 'Rows separated by semicolons, values by commas. The first row names the columns; the last column is what the tree should predict. Every attribute is a category (words, not numbers): a node asks "what is the outlook?" and gets one branch per answer.',
  code: () => CODE,
  random: (rand, v) => {
    const vals = [
      ['sunny', 'rain', 'cloudy'],
      ['hot', 'mild', 'cold'],
      ['high', 'normal'],
      ['weak', 'strong'],
    ];
    const names = ['sky', 'temp', 'humid', 'wind'];
    const f = randomInt(rand, 2, 4);
    const key = randomInt(rand, 0, f - 1);
    const good = vals[key][randomInt(rand, 0, vals[key].length - 1)];
    const rows = Array.from({ length: randomInt(rand, 6, 14) }, () => {
      const r = names.slice(0, f).map((_, i) => vals[i][randomInt(rand, 0, vals[i].length - 1)]);
      const yes = (r[key] === good) !== rand() < 0.15;
      return [...r, yes ? 'yes' : 'no'].join(',');
    });
    return {
      ...v,
      data: [[...names.slice(0, f), 'go'].join(','), ...rows].join('; '),
      depth: String(randomInt(rand, 1, 4)),
    };
  },
  run: (v) => {
    const data = parseDataset(v['data']);
    const maxDepth = parseOneInt(v['depth'], 'the maximum depth', 1, 4);
    const crit = v['criterion'] === 'entropy' ? 'entropy' : 'gini';
    const cname = crit === 'entropy' ? 'entropy' : 'Gini';
    const { attrs, classes } = data;
    const nc = attrs.length;
    const root: TreeNode = { id: 'root', rows: data.rows, children: [] };
    let current: TreeNode | null = null;
    let trying = -1;
    let best = -1;
    let scores: { a: number; gain: number }[] = [];
    let leaves = 0;
    let questions = 0;

    const isLeafPure = (n: TreeNode) => new Set(n.rows.map((r) => r[nc])).size === 1;
    const t = new SceneTracer(() => ({
      chips: [
        { label: 'rows', value: data.rows.length },
        { label: 'questions', value: questions },
        { label: 'leaves', value: leaves },
        { label: 'criterion', value: cname },
      ],
      panels: [
        treePanel(
          'decision tree',
          root,
          (n) => n.children.map((c) => c.node),
          (n) => ({
            id: n.id,
            label: n.leaf !== undefined ? n.leaf : n.attr !== undefined ? `${attrs[n.attr]}?` : '?',
            sub: countText(n.rows, classes),
            shape: 'rect' as const,
            width: 92,
            state: (n === current
              ? 'active'
              : n.leaf !== undefined
                ? isLeafPure(n)
                  ? 'sorted'
                  : 'swap'
                : n.attr === undefined
                  ? 'frontier'
                  : undefined) as VisualState | undefined,
          }),
          {
            xGap: 104,
            yGap: 86,
            edge: (p, c) => ({ label: p.children.find((x) => x.node === c)?.value }),
          },
        ),
        scores.length
          ? cellsPanel(
              `gain of each question (${cname})`,
              scores.map((s) => `${attrs[s.a]} ${fmt(s.gain, 3)}`),
              Object.fromEntries(
                scores.map((s, i) => [
                  i,
                  s.a === trying ? 'compare' : s.a === best ? 'found' : undefined,
                ]),
              ),
            )
          : cellsPanel(`gain of each question (${cname})`, ['–']),
        matrixPanel(
          'training rows',
          data.rows.map((r) => [...r]),
          (r, c) =>
            current && !current.rows.includes(data.rows[r])
              ? 'muted'
              : c === trying
                ? 'compare'
                : c === nc
                  ? undefined
                  : current
                    ? 'active'
                    : undefined,
          { cols: [...attrs, data.target], rows: data.rows.map((_, i) => String(i + 1)) },
        ),
      ],
    }));

    t.snap(
      `Goal: learn a flow chart of questions that predicts "${data.target}" from ${plural(attrs.length, 'attribute')} (${attrs.join(', ')}), using ${plural(data.rows.length, 'example')}: ${countText(data.rows, classes)}. At every node the tree asks the question whose answers split the rows into the purest groups. Purity is measured with ${crit === 'gini' ? 'Gini impurity: 1 − Σ p², the chance that two random rows of the group disagree' : 'entropy: −Σ p · log₂ p, the bits needed to tell the class'}; 0 means pure.`,
      -1,
      { rows: data.rows.length, attributes: attrs.length },
    );

    const build = (
      node: TreeNode,
      depth: number,
      used: ReadonlySet<number>,
      path: string,
    ): void => {
      current = node;
      scores = [];
      trying = -1;
      best = -1;
      const imp = impurity(node.rows, crit);
      const where = path ? ` (${path})` : '';
      const free = attrs.map((_, a) => a).filter((a) => !used.has(a));
      if (imp === 0 || depth === maxDepth || !free.length) {
        node.leaf = majority(node.rows, classes);
        leaves++;
        t.snap(
          imp === 0
            ? `Node${where}: all ${plural(node.rows.length, 'row')} say "${node.leaf}" – pure (${cname} 0). Make it a leaf.`
            : `Node${where}: ${countText(node.rows, classes)} is mixed, but ${depth === maxDepth ? `the maximum depth ${maxDepth} is reached` : 'every attribute has been asked already'}. Leaf = the majority, "${node.leaf}".`,
          1,
          { depth, [cname]: fmt(imp, 3), leaf: node.leaf },
        );
        return;
      }
      t.snap(
        `Node${where}: ${plural(node.rows.length, 'row')}, ${countText(node.rows, classes)}. ${cname} = ${
          crit === 'gini'
            ? `1 − (${classes
                .map((c) => node.rows.filter((r) => r[nc] === c).length)
                .filter(Boolean)
                .map((n) => `${n}/${node.rows.length}`)
                .join(')² − (')})²`
            : `−Σ p·log₂ p`
        } = ${fmt(imp, 3)}. Try every question that is still open: ${free.map((a) => attrs[a]).join(', ')}.`,
        2,
        { depth, rows: node.rows.length, [cname]: fmt(imp, 3) },
      );
      let top = -1;
      let topGain = -1;
      for (const a of free) {
        const g = gainOf(node.rows, a, crit);
        trying = a;
        scores = [...scores, { a, gain: g.gain }];
        const parts = [...g.parts];
        if (g.gain > topGain + 1e-12) {
          topGain = g.gain;
          top = a;
        }
        t.snap(
          `Ask "${attrs[a]}?": ${parts.map(([val, rs]) => `${val} → ${countText(rs, classes)} (${fmt(impurity(rs, crit), 3)})`).join('; ')}. Weighted ${cname} after = ${parts.map(([, rs]) => `${rs.length}/${node.rows.length}·${fmt(impurity(rs, crit), 3)}`).join(' + ')} = ${fmt(g.after, 3)}. Gain = ${fmt(imp, 3)} − ${fmt(g.after, 3)} = ${fmt(g.gain, 3)}.`,
          3,
          { attribute: attrs[a], after: fmt(g.after, 3), gain: fmt(g.gain, 3) },
        );
      }
      trying = -1;
      best = top;
      if (topGain <= 1e-12) {
        node.leaf = majority(node.rows, classes);
        leaves++;
        t.snap(
          `No question makes the groups any purer (every gain is 0), so splitting would not help. Leaf = the majority, "${node.leaf}".`,
          4,
          { leaf: node.leaf },
        );
        return;
      }
      node.attr = top;
      questions++;
      const parts = [...split(node.rows, top)];
      node.children = parts.map(([value, rs]) => ({
        value,
        node: { id: `${node.id}/${value}`, rows: rs, children: [] },
      }));
      t.snap(
        `Best question: "${attrs[top]}?" with gain ${fmt(topGain, 3)}${
          scores.length > 1
            ? ` (the others: ${scores
                .filter((s) => s.a !== top)
                .map((s) => `${attrs[s.a]} ${fmt(s.gain, 3)}`)
                .join(', ')})`
            : ''
        }. The node gets one branch per answer: ${parts.map(([val]) => val).join(', ')}.`,
        4,
        { question: attrs[top], gain: fmt(topGain, 3) },
      );
      const next = new Set(used).add(top);
      for (const c of node.children)
        build(c.node, depth + 1, next, `${path ? path + ', ' : ''}${attrs[top]} = ${c.value}`);
    };
    build(root, 0, new Set(), '');

    current = null;
    scores = [];
    best = -1;
    const right = data.rows.filter((r) => predict(root, r, classes) === r[nc]).length;
    let height = 0;
    const walk = (n: TreeNode, d: number): void => {
      height = Math.max(height, d);
      n.children.forEach((c) => walk(c.node, d + 1));
    };
    walk(root, 0);
    const sample = data.rows[0];
    return t.finish(
      `Done: ${plural(questions, 'question')}, ${plural(leaves, 'leaf', 'leaves')}, depth ${height}. On the training rows the tree is right ${right} of ${data.rows.length} times (${fmt((100 * right) / data.rows.length, 1)} %). To predict, follow the answers – row 1 (${attrs.map((a, i) => `${a} = ${sample[i]}`).join(', ')}) ends in "${predict(root, sample, classes)}". A tree that is 100 % right on its training rows may still be wrong on new ones (overfitting): a depth limit keeps it simple.`,
      6,
      { questions, leaves, depth: height, accuracy: `${right}/${data.rows.length}` },
    );
  },
};
