import { TestBed } from '@angular/core/testing';
import { TreeStage } from './tree-stage';

describe('TreeStage', () => {
  it('renders nodes and rows', async () => {
    const fixture = TestBed.createComponent(TreeStage);
    fixture.componentRef.setInput('state', {
      nodes: [{ id: 1, x: 0, y: 0, label: '5' }],
      edges: [],
      rows: [{ label: 'visit order', cells: [{ id: 'a', value: 5 }] }],
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(1);
    expect(el.textContent).toContain('visit order');
  });

  it('shows the empty message', async () => {
    const fixture = TestBed.createComponent(TreeStage);
    fixture.componentRef.setInput('state', { nodes: [], edges: [] });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('empty');
  });
});
