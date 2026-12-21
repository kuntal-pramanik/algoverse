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
});
