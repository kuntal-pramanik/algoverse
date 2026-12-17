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

  it('reserves room above the bars for value labels only when they are shown', async () => {
    const fixture = TestBed.createComponent(BarChart);
    fixture.componentRef.setInput('bars', [{ id: 0, value: 3 }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.track')?.classList.contains('with-values')).toBe(true);
    expect(el.querySelector('.val')?.textContent).toBe('3');
    fixture.componentRef.setInput('showValues', false);
    await fixture.whenStable();
    expect(el.querySelector('.track')?.classList.contains('with-values')).toBe(false);
    expect(el.querySelector('.val')).toBeNull();
  });
});
