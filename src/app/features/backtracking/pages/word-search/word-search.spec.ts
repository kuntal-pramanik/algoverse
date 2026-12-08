import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WordSearchPage } from './word-search';

describe('WordSearchPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the letter grid, runs sample words and validates input', async () => {
    const fixture = TestBed.createComponent(WordSearchPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(12);

    const sample = [...el.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) =>
      b.textContent?.includes('ABCB'),
    )!;
    sample.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('ABCB');

    const grid = el.querySelector('input[aria-label="Grid"]') as HTMLInputElement;
    grid.value = 'ABC DE';
    grid.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('same number of letters');
  });
});
