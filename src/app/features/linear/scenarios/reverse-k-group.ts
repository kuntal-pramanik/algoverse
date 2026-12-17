import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { parseInts, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, graphPanel, plural } from '../../../ui/scene-view/scene';

export const REVERSE_K_GROUP: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'reverse-k-group',
  legend: [
    { state: 'frontier', label: 'Current group' },
    { state: 'active', label: 'cur' },
    { state: 'pivot', label: 'prev' },
    { state: 'sorted', label: 'Finished' },
    { state: 'muted', label: 'Left as it is' },
  ],
  fields: [
    { id: 'list', label: 'List values', kind: 'text', default: '1, 2, 3, 4, 5, 6, 7, 8' },
    { id: 'k', label: 'Group size k', kind: 'number', default: '3', min: 1, max: 12 },
  ],
  examples: [{ label: 'Swap pairs (k = 2)', values: { list: '1, 2, 3, 4, 5', k: '2' } }],
  code: () => [
    'tail ← dummy before the head',
    'repeat',
    '  look k nodes ahead; if fewer than k: stop',
    '  prev ← node after the group; cur ← first node of the group',
    '  k times: next ← cur.next; cur.next ← prev',
    '           prev ← cur; cur ← next',
    '  tail.next ← prev      ▸ new first node of the group',
    '  tail ← old first node ▸ now the last of the group',
    'return dummy.next',
  ],
  random: (rand) => ({
    list: Array.from({ length: randomInt(rand, 6, 10) }, () => randomInt(rand, 1, 99)).join(', '),
    k: String(randomInt(rand, 2, 4)),
  }),
  run: (v) => {
    const values = parseInts(v['list'], { what: 'values', maxCount: 12 });
    const k = parseOneInt(v['k'], 'k', 1, 12);
    const n = values.length;
    const END = -1;
    const next = values.map((_, i) => (i + 1 < n ? i + 1 : END));
    let order = values.map((_, i) => i);
    let head = 0;
    let marks: Record<number, VisualState> = {};
    const finished = new Set<number>();
    const t = new SceneTracer(() => {
      const at = new Map(order.map((id, i) => [id, i]));
      return {
        chips: [{ label: 'k', value: k }],
        panels: [
          graphPanel(
            'linked list',
            [
              ...order.map((id, i) => ({
                id,
                x: i * 78,
                y: 0,
                label: String(values[id]),
                state: marks[id] ?? (finished.has(id) ? 'sorted' : 'default'),
                badge: id === head ? 'head' : undefined,
              })),
              { id: 'null', x: n * 78, y: 0, label: '∅', state: 'muted' as const },
            ],
            next.map((to, id) => {
              const from = at.get(id)!;
              const target = to === END ? n : at.get(to)!;
              return {
                id: `n${id}`,
                from: id,
                to: to === END ? 'null' : to,
                directed: true,
                curve: Math.abs(target - from) > 1 ? (target > from ? -46 : 46) : 0,
                state: marks[id] === 'pivot' ? ('active' as const) : ('default' as const),
              };
            }),
          ),
        ],
      };
    });
    const val = (i: number) => (i === END ? '∅' : String(values[i]));
    t.snap(
      `Goal: reverse every block of ${plural(k, 'node')} by re-pointing arrows – no values are copied. A block that is too short at the end stays as it is.`,
      0,
      { n, k },
    );
    let tail = END; // END stands for the dummy node
    let start = 0;
    let groups = 0;
    while (start + k <= n) {
      const group = order.slice(start, start + k);
      const after = start + k < n ? order[start + k] : END;
      marks = Object.fromEntries(group.map((i) => [i, 'frontier']));
      t.snap(
        `${k} nodes ahead exist (${group.map(val).join(', ')}), so this group will be reversed.`,
        2,
        { group: groups + 1 },
      );
      let prev = after;
      let cur = group[0];
      t.snap(
        `prev starts at the node after the group (${val(prev)}): that is where the old first node ${val(cur)} must point in the end.`,
        3,
        { prev: val(prev), cur: val(cur) },
      );
      for (let c = 0; c < k; c++) {
        const follow = next[cur];
        next[cur] = prev;
        marks = Object.fromEntries(group.map((i) => [i, 'frontier']));
        marks[cur] = 'pivot';
        if (c + 1 < k) marks[follow] = 'active';
        t.snap(
          `Remember next = ${val(follow)}, then turn the arrow of ${val(cur)} around: it now points to ${val(prev)}.`,
          4,
          { cur: val(cur), prev: val(prev), next: val(follow) },
        );
        prev = cur;
        cur = follow;
      }
      if (tail === END) head = prev;
      else next[tail] = prev;
      order = [...order.slice(0, start), ...group.reverse(), ...order.slice(start + k)];
      marks = {};
      group.forEach((i) => finished.add(i));
      t.snap(
        `Connect the finished part to ${val(prev)}, the new first node of the group. The old first node ${val(order[start + k - 1])} is now its last.`,
        6,
        { head: val(head) },
      );
      tail = order[start + k - 1];
      start += k;
      groups++;
    }
    const rest = order.slice(start);
    marks = Object.fromEntries(rest.map((i) => [i, 'muted']));
    const out: number[] = [];
    for (let i = head; i !== END; i = next[i]) out.push(values[i]);
    return t.finish(
      `${rest.length ? `Only ${plural(rest.length, 'node')} left, fewer than ${k}, so they keep their order. ` : ''}Result: ${out.join(' → ')}. ${plural(groups, 'group')} reversed in one pass with O(1) extra memory.`,
      8,
      { result: out.join(' '), groups },
    );
  },
};
