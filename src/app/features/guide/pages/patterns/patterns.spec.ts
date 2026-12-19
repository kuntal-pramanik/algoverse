import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PATTERNS } from '../../../../data/mocks/patterns';
import { PatternsPage } from './patterns';

describe('PatternsPage', () => {
  it('lists all patterns, then the ones that fit the description', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PatternsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('article').length).toBe(PATTERNS.length);
    expect(el.querySelectorAll('a.topic').length).toBeGreaterThan(60);
    const ask = async (text: string) => {
      const area = el.querySelector('textarea')!;
      area.value = text;
      area.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    await ask('merge overlapping intervals');
    expect(el.querySelector('article.best h2')?.textContent).toBe('Sort, then sweep once');
    expect([...el.querySelectorAll('article.best mark')].map((m) => m.textContent)).toContain(
      'overlap',
    );
    await ask('xyz');
    expect(el.textContent).toContain('No pattern recognised');
    el.querySelector<HTMLButtonElement>('.sample')!.click();
    await fixture.whenStable();
    expect(el.querySelector('article.best h2')?.textContent).toBe('Sliding window');
  });
});
