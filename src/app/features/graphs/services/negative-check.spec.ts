import { GraphParser } from './graph-parser';
import { checkDijkstra, describeCheck } from './negative-check';
import { COUNTEREXAMPLES } from '../../../data/mocks/counterexamples';

describe('negative-check', () => {
  const parser = new GraphParser();
  const graph = (text: string) => {
    const r = parser.parse(text);
    if (!r.ok) throw new Error(r.error);
    return r.preset;
  };

  it('shows where a negative edge fools Dijkstra', () => {
    const check = checkDijkstra(graph(COUNTEREXAMPLES['dijkstra'].text!), 'S');
    expect(check.dijkstra.get('A')).toBe(1);
    expect(check.truth.get('A')).toBe(0);
    expect(check.dijkstra.get('C')).toBe(2);
    expect(check.truth.get('C')).toBe(1);
    expect(check.wrong).toEqual(['A', 'C']);
    expect(describeCheck(check)).toContain('A is 0, not 1');
  });

  it('agrees with Bellman-Ford when weights are non-negative', () => {
    const check = checkDijkstra(graph('A-B 4, B-C 2, A-C 7'), 'A');
    expect(check.wrong).toEqual([]);
    expect(check.truth.get('C')).toBe(6);
    expect(describeCheck(check)).toContain('agrees');
  });
});
