import { TestBed } from '@angular/core/testing';
import { SpanChart } from './span-chart';

describe('SpanChart', () => {
  it('places every interval on the number line', async () => {
    const fixture = TestBed.createComponent(SpanChart);
    fixture.componentRef.setInput('max', 10);
    fixture.componentRef.setInput('spans', [
      { id: 'a', label: '2–4', from: 2, to: 4, state: 'found' },
      { id: 'b', label: '5–10', from: 5, to: 10 },
    ]);
    await fixture.whenStable();
    const bars = fixture.nativeElement.querySelectorAll('.bar') as NodeListOf<HTMLElement>;
    expect(bars.length).toBe(2);
    expect(bars[0].style.left).toBe('20%');
    expect(bars[1].style.width).toBe('50%');
    expect(bars[0].classList).toContain('vs-found');
  });

  it('groups bars into named rows and marks the current time', async () => {
    const fixture = TestBed.createComponent(SpanChart);
    fixture.componentRef.setInput('max', 100);
    fixture.componentRef.setInput('rows', ['P1', 'P2', 'P3']);
    fixture.componentRef.setInput('now', 40);
    fixture.componentRef.setInput('spans', [
      { id: 'a', label: '20', from: 0, to: 20, row: 0 },
      { id: 'b', label: '2', from: 20, to: 22, row: 1 },
      { id: 'c', label: '18', from: 22, to: 40, row: 0 },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const lanes = [...el.querySelectorAll<HTMLElement>('.lane')];
    expect(lanes.map((l) => l.querySelectorAll('.bar').length)).toEqual([2, 1, 0]);
    expect(lanes.map((l) => l.querySelector('.name')!.textContent)).toEqual(['P1', 'P2', 'P3']);
    // too narrow for its label
    expect(lanes[1].querySelector('.txt')!.textContent).toBe('');
    expect(el.querySelector<HTMLElement>('.now')!.style.left).toBe('40%');
  });
});
