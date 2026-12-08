import { TestBed } from '@angular/core/testing';
import { CoinPile } from './coin-pile';

describe('CoinPile', () => {
  it('draws at most 8 coins per stack and counts all', async () => {
    const fixture = TestBed.createComponent(CoinPile);
    fixture.componentRef.setInput('pile', [
      { coin: 25, count: 2 },
      { coin: 1, count: 12 },
    ]);
    fixture.componentRef.setInput('title', 'Greedy');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.coin').length).toBe(10);
    expect(el.textContent).toContain('×12');
    expect(el.textContent).toContain('14 coins');
  });
});
