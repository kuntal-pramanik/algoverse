import { TestBed } from '@angular/core/testing';
import { RingBuffer } from './ring-buffer';

describe('RingBuffer', () => {
  it('draws one slot per capacity and both markers', async () => {
    const fixture = TestBed.createComponent(RingBuffer);
    fixture.componentRef.setInput('slots', [
      { id: 's0', value: 3 },
      { id: 's1', value: '', empty: true },
      { id: 's2', value: 5, state: 'new' },
      { id: 's3', value: '', empty: true },
    ]);
    fixture.componentRef.setInput('front', 0);
    fixture.componentRef.setInput('rear', 2);
    fixture.componentRef.setInput('count', 2);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.slot').length).toBe(4);
    expect(el.querySelectorAll('g.slot.empty').length).toBe(2);
    expect(el.querySelector('.marker.front')).toBeTruthy();
    expect(el.querySelector('.marker.rear')).toBeTruthy();
    expect(el.textContent).toContain('2 / 4');
  });
});
