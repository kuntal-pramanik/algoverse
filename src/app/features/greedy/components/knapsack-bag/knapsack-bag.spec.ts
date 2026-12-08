import { TestBed } from '@angular/core/testing';
import { KnapsackBag } from './knapsack-bag';

describe('KnapsackBag', () => {
  it('renders items, bag segments and totals', async () => {
    const fixture = TestBed.createComponent(KnapsackBag);
    fixture.componentRef.setInput('state', {
      items: [
        { id: 'A', weight: 10, value: 60, ratio: 6, taken: 1, state: 'found' },
        { id: 'B', weight: 20, value: 100, ratio: 5, taken: 0.5, state: 'path' },
      ],
      capacity: 20,
      remaining: 0,
      total: 110,
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.item').length).toBe(2);
    const segs = el.querySelectorAll<HTMLElement>('.seg');
    expect(segs.length).toBe(2);
    expect(segs[0].style.height).toBe('50%');
    expect(el.textContent).toContain('10 of B');
    expect(el.querySelector('.total')?.textContent).toContain('110');
  });
});
