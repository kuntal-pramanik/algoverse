import { TestBed } from '@angular/core/testing';
import { GraphState } from '../../models/graph';
import { GraphAside } from './graph-aside';

describe('GraphAside', () => {
  it('renders structure, chips, result and table', async () => {
    const view: GraphState = {
      nodes: {},
      edges: {},
      subs: {},
      structure: { label: 'Queue', items: [{ id: 'B#1', value: 'B', state: 'active' }] },
      chips: { label: 'Visit order', chips: ['A'] },
      table: [{ node: 'A', value: '0', parent: '–', state: 'visited' }],
      columns: ['node', 'dist', 'parent'],
      result: 'done!',
    };
    const fixture = TestBed.createComponent(GraphAside);
    fixture.componentRef.setInput('view', view);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Queue');
    expect(el.querySelectorAll('.cell').length).toBe(1);
    expect(el.textContent).toContain('Visit order');
    expect(el.textContent).toContain('done!');
    expect(el.querySelector('tr.vs-visited')?.textContent).toContain('A');
  });
});
