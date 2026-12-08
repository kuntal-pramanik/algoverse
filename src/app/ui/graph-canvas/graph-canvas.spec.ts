import { TestBed } from '@angular/core/testing';
import { GraphCanvas } from './graph-canvas';

describe('GraphCanvas', () => {
  it('renders nodes, edges and labels and emits clicks', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    fixture.componentRef.setInput('nodes', [
      { id: 'A', x: 0, y: 0, label: 'A' },
      { id: 'B', x: 120, y: 40, label: 'B', state: 'visited', sub: 'd=4' },
    ]);
    fixture.componentRef.setInput('edges', [
      { id: 'A-B', from: 'A', to: 'B', label: '4', directed: true },
    ]);
    fixture.componentRef.setInput('interactive', true);
    const clicks: unknown[] = [];
    fixture.componentInstance.nodeClick.subscribe((id) => clicks.push(id));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(2);
    expect(el.querySelectorAll('path.edge').length).toBe(1);
    expect(el.textContent).toContain('d=4');
    el.querySelectorAll('g.node')[1].dispatchEvent(new MouseEvent('click'));
    expect(clicks).toEqual(['B']);
  });
});
