import { TestBed } from '@angular/core/testing';
import { BTreeEngine } from '../../services/b-tree-engine';
import { BTreeView } from './btree-view';

describe('BTreeView', () => {
  it('draws one box per node and one text per key', async () => {
    const engine = TestBed.inject(BTreeEngine);
    const model = engine.seed(3, [10, 20, 30, 40]);
    const fixture = TestBed.createComponent(BTreeView);
    fixture.componentRef.setInput('state', engine.view(model));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(engine.view(model).nodes.length);
    expect(el.querySelectorAll('text.key').length).toBe(4);
    expect(el.querySelectorAll('path.edge').length).toBe(engine.view(model).edges.length);
  });
});
