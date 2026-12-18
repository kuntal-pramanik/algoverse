import { TestBed } from '@angular/core/testing';
import { PlaneView } from './plane-view';

describe('PlaneView', () => {
  it('draws points, segments, regions and the sweep line', async () => {
    const fixture = TestBed.createComponent(PlaneView);
    fixture.componentRef.setInput('data', {
      points: [{ id: 'A', x: 10, y: 20, label: 'A', state: 'active' }],
      segments: [{ id: 's', x1: 0, y1: 0, x2: 50, y2: 50, dashed: true }],
      regions: [
        {
          id: 'r',
          points: [
            [0, 0],
            [10, 0],
            [0, 10],
          ],
        },
      ],
      sweepX: 30,
    });
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.pt')?.classList).toContain('vs-active');
    expect(el.querySelector('.lbl')?.textContent).toBe('A');
    expect(el.querySelector('.seg')?.classList).toContain('dashed');
    expect(el.querySelectorAll('.region, .sweep').length).toBe(2);
  });
});
