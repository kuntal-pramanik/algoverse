import { TestBed } from '@angular/core/testing';
import { ComplexityBadges } from './complexity-badges';

describe('ComplexityBadges', () => {
  it('colours by growth class', async () => {
    const fixture = TestBed.createComponent(ComplexityBadges);
    fixture.componentRef.setInput('items', [
      { label: 'Best', value: 'O(1)' },
      { label: 'Avg', value: 'O(log n)' },
      { label: 'Worst', value: 'O(n²)' },
      { label: 'Perm', value: 'O(n!)' },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.t-great')?.textContent).toContain('O(1)');
    expect(el.querySelector('.t-good')?.textContent).toContain('log');
    expect(el.querySelector('.t-meh')?.textContent).toContain('n²');
    expect(el.querySelector('.t-bad')?.textContent).toContain('n!');
  });
});
