import { TestBed } from '@angular/core/testing';
import { SegmentedControl } from './segmented-control';

describe('SegmentedControl', () => {
  async function render() {
    const fixture = TestBed.createComponent(SegmentedControl);
    fixture.componentRef.setInput('options', [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    fixture.componentRef.setInput('value', 'a');
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('selects an option', async () => {
    const { fixture, el } = await render();
    el.querySelectorAll('button')[1].click();
    expect(fixture.componentInstance.value()).toBe('b');
  });

  it('offers arrows only towards hidden options', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('.nav')).toBeNull();
    const row = el.querySelector('.seg') as HTMLElement;
    Object.defineProperties(row, {
      scrollWidth: { value: 500 },
      clientWidth: { value: 200 },
      scrollLeft: { value: 0, writable: true },
    });
    const sides = async (left: number) => {
      row.scrollLeft = left;
      row.dispatchEvent(new Event('scroll'));
      await fixture.whenStable();
      return [!!el.querySelector('.prev'), !!el.querySelector('.next')];
    };
    expect(await sides(0)).toEqual([false, true]);
    expect(await sides(120)).toEqual([true, true]);
    expect(await sides(300)).toEqual([true, false]);
    const scroll = vi.fn();
    row.scrollBy = scroll;
    el.querySelector<HTMLElement>('.prev')!.click();
    expect(scroll).toHaveBeenCalledWith({ left: -140, behavior: 'smooth' });
  });
});
