import { TestBed } from '@angular/core/testing';
import { HashingEngine } from '../../services/hashing-engine';
import { HashTableView } from './hash-table-view';

describe('HashTableView', () => {
  it('renders chains for separate chaining', async () => {
    const engine = TestBed.inject(HashingEngine);
    const fixture = TestBed.createComponent(HashTableView);
    fixture.componentRef.setInput('state', engine.view(engine.build('chaining', 5, [1, 6, 11, 2])));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('li.row').length).toBe(5);
    expect(el.querySelectorAll('li.row')[1].querySelectorAll('.node').length).toBe(3);
  });

  it('shows tombstones for open addressing', async () => {
    const engine = TestBed.inject(HashingEngine);
    const model = engine.remove(engine.build('linear', 7, [3, 10]), 3).model;
    const fixture = TestBed.createComponent(HashTableView);
    fixture.componentRef.setInput('state', engine.view(model));
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.tomb')?.textContent).toContain(
      'DEL',
    );
  });
});
