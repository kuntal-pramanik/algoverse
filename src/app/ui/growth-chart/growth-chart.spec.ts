import { TestBed } from '@angular/core/testing';
import { GrowthChart, compact } from './growth-chart';

describe('GrowthChart', () => {
  const series = [
    {
      id: 'a',
      label: 'Alpha',
      state: 'swap' as const,
      points: [16, 32, 64].map((n) => ({ x: n, y: n * n })),
    },
    { id: 'b', label: 'Beta', state: 'sorted' as const, points: [{ x: 16, y: 0 }] },
  ];

  async function render(scale: 'linear' | 'log') {
    const fixture = TestBed.createComponent(GrowthChart);
    fixture.componentRef.setInput('series', series);
    fixture.componentRef.setInput('xs', [16, 32, 64]);
    fixture.componentRef.setInput('scale', scale);
    fixture.componentRef.setInput('highlight', 32);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws one line and one dot per point with the state colour', async () => {
    const el = await render('linear');
    expect(el.querySelectorAll('g.vs-swap circle.dot').length).toBe(3);
    expect(el.querySelector('g.vs-swap path.line')?.getAttribute('d')).toMatch(/^M.+L.+L/);
    expect(el.querySelector('line.marker')).toBeTruthy();
    expect(el.textContent).toContain('Alpha');
    expect(el.querySelectorAll('path.guide').length).toBe(0);
  });

  it('skips zero counts and adds reference curves on log–log axes', async () => {
    const el = await render('log');
    expect(el.querySelectorAll('g.vs-sorted circle.dot').length).toBe(0);
    expect(el.querySelectorAll('path.guide').length).toBeGreaterThan(0);
    expect(el.textContent).toContain('O(n²)');
  });

  it('formats compact numbers', () => {
    expect(compact(950)).toBe('950');
    expect(compact(1200)).toBe('1.2k');
    expect(compact(3_400_000)).toBe('3.4M');
    expect(compact(2.5)).toBe('2.5');
  });
});
