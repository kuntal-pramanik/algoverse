import { TestBed } from '@angular/core/testing';
import { BarChart } from './bar-chart';

describe('BarChart', () => {
  it('renders bars in stable id order with positions', async () => {
    const fixture = TestBed.createComponent(BarChart);
    fixture.componentRef.setInput('bars', [
      { id: 2, value: 5, state: 'compare' },
      { id: 1, value: 10 },
    ]);
    await fixture.whenStable();
    const slots = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.slot');
    expect(slots.length).toBe(2);
    // id 1 rendered first but positioned at index 1
    expect(slots[0].style.transform).toContain('100%');
    expect(slots[1].classList.contains('vs-compare')).toBe(true);
  });
});
