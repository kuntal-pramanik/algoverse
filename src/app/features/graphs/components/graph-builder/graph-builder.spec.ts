import { TestBed } from '@angular/core/testing';
import { GraphBuilder, DrawnGraph } from './graph-builder';

describe('GraphBuilder', () => {
  async function create() {
    const fixture = TestBed.createComponent(GraphBuilder);
    await fixture.whenStable();
    return fixture;
  }

  it('adds vertices, connects them and builds an edge list', async () => {
    const fixture = await create();
    const b = fixture.componentInstance;
    b.addNode(100, 100);
    b.addNode(300, 100);
    b.addNode(300, 250);
    b.addNode(110, 105); // too close to A
    expect(b.nodes().map((n) => n.id)).toEqual(['A', 'B', 'C']);
    b.connect('A', 'B');
    b.connect('B', 'A'); // same road in an undirected graph
    b.connect('B', 'C');
    b.setWeight(1, '7');
    expect(b.text()).toBe('A-B 1, B-C 7');
    b.setDirected(true);
    b.connect('B', 'A');
    expect(b.text()).toBe('A>B 1, B>C 7, B>A 1');
    b.setDirected(false); // opposite one-way edges collapse
    expect(b.text()).toBe('A-B 1, B-C 7');
    b.weighted.set(false);
    expect(b.text()).toBe('A-B, B-C');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('g.node').length).toBe(3);
  });

  it('erases vertices with their edges and emits the drawing', async () => {
    const fixture = await create();
    const b = fixture.componentInstance;
    const sent: DrawnGraph[] = [];
    b.useGraph.subscribe((g) => sent.push(g));
    b.submit(); // nothing to send yet
    expect(sent).toEqual([]);
    b.addNode(100, 100);
    b.addNode(300, 100);
    b.addNode(500, 100);
    b.connect('A', 'B');
    b.connect('B', 'C');
    b.removeNode('C');
    expect(b.edges().length).toBe(1);
    b.submit();
    expect(sent[0].text).toBe('A-B 1');
    expect(sent[0].positions['A']).toEqual({ x: 100, y: 100 });
  });

  it('loads a preset scaled into the board', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('initial', {
      id: 'x',
      name: 'x',
      description: '',
      directed: true,
      weighted: true,
      start: 'A',
      algorithms: [],
      nodes: [
        { id: 'A', x: 0, y: 0 },
        { id: 'B', x: 2000, y: 1000 },
      ],
      edges: [{ from: 'A', to: 'B', w: 5 }],
    });
    await fixture.whenStable();
    const b = fixture.componentInstance;
    expect(b.directed()).toBe(true);
    expect(b.text()).toBe('A>B 5');
    for (const n of b.nodes()) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(640);
      expect(n.y).toBeLessThanOrEqual(360);
    }
  });
});
