import { TestBed } from '@angular/core/testing';
import { Scene, SceneTracer, cellsPanel, matrixPanel, plural, treePanel } from './scene';
import { SceneView } from './scene-view';

interface N {
  v: number;
  l?: N;
  r?: N;
}
const tree: N = { v: 2, l: { v: 1 }, r: { v: 3 } };

const scene: Scene = {
  chips: [{ label: 'n', value: 3 }],
  panels: [
    cellsPanel('cells', [4, 5], { 1: 'active' }),
    { kind: 'bars', label: 'bars', bars: [{ id: 0, value: 3 }] },
    treePanel(
      'tree',
      tree,
      (n) => [n.l, n.r],
      (n) => ({ id: n.v, label: String(n.v) }),
    ),
    matrixPanel('matrix', [[1, 2]], (_, c) => (c ? 'found' : undefined)),
    { kind: 'spans', label: 'spans', min: 0, max: 5, spans: [] },
    { kind: 'plane', label: 'plane', points: [{ id: 'p', x: 1, y: 1 }] },
    cellsPanel('nothing', []),
  ],
};

describe('SceneView', () => {
  it('renders each panel kind under its label', async () => {
    const fixture = TestBed.createComponent(SceneView);
    fixture.componentRef.setInput('scene', scene);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    for (const tag of [
      'array-cells',
      'bar-chart',
      'graph-canvas',
      'matrix-grid',
      'span-chart',
      'plane-view',
    ])
      expect(el.querySelectorAll(tag).length, tag).toBe(1);
    expect([...el.querySelectorAll('h3')].map((h) => h.textContent)).toContain('nothing');
    expect(el.textContent).toContain('empty');
  });

  it('lays trees out with the left child on the left', () => {
    const p = scene.panels[2];
    if (p.kind !== 'graph') throw new Error('expected a graph');
    const x = (id: number) => p.nodes.find((n) => n.id === id)!.x;
    expect(x(1)).toBeLessThan(x(2));
    expect(x(2)).toBeLessThan(x(3));
    expect(p.edges.length).toBe(2);
  });
});

describe('SceneTracer', () => {
  it('snapshots the drawing at each step and always keeps the summary', () => {
    let n = 0;
    const t = new SceneTracer(() => ({ panels: [cellsPanel('n', [n])] }));
    for (n = 0; n < 5000; n++) t.snap(`step ${n}`);
    const frames = t.finish('done', 1);
    expect(t.truncated).toBe(true);
    expect(frames.length).toBeLessThan(5000);
    expect(frames.at(-1)!.note).toBe('done');
    expect(JSON.stringify(frames[3].state)).toContain('"value":3');
  });

  it('writes plurals', () => {
    expect([plural(1, 'step'), plural(2, 'step'), plural(2, 'box', 'boxes')]).toEqual([
      '1 step',
      '2 steps',
      '2 boxes',
    ]);
  });
});
