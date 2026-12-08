import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CombinationSumPage } from './combination-sum';

describe('CombinationSumPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows the recursion tree, the results and validates input', async () => {
    const fixture = TestBed.createComponent(CombinationSumPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance['store'].player.last();
    await fixture.whenStable();
    expect(el.querySelectorAll('g.node').length).toBeGreaterThan(5);
    expect(el.textContent).toContain('Combinations (3)');

    const cand = el.querySelector('input[aria-label="Candidates"]') as HTMLInputElement;
    cand.value = '1, 2';
    cand.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('between 2 and 12');
  });
});
