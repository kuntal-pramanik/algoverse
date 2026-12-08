import { TestBed } from '@angular/core/testing';
import { ActivityTimeline } from './activity-timeline';

describe('ActivityTimeline', () => {
  it('positions bars on the time axis and shows the busy marker', async () => {
    const fixture = TestBed.createComponent(ActivityTimeline);
    fixture.componentRef.setInput('state', {
      activities: [
        { id: 'B', start: 5, end: 10, row: 0, state: 'found' },
        { id: 'A', start: 0, end: 5, row: 1, state: 'removed' },
      ],
      lastFinish: 10,
      selected: ['B'],
      horizon: 10,
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const bars = el.querySelectorAll<HTMLElement>('.bar');
    expect(bars.length).toBe(2);
    // stable id order: A first, on row 1
    expect(bars[0].style.transform).toContain('34px');
    expect(bars[1].style.left).toBe('50%');
    expect(el.querySelector('.marker')?.textContent).toContain('busy until 10');
  });
});
