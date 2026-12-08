import { TestBed } from '@angular/core/testing';
import { GeoState } from '../../models/geometry';
import { PointPlane } from './point-plane';

const state: GeoState = {
  points: { P1: 'found', P2: 'muted' },
  labels: { P1: 'h1' },
  segments: [{ id: 's', a: 'P1', b: 'P2', state: 'path' }],
  divideX: 50,
  strip: { x1: 40, x2: 60 },
  list: { label: '', items: [] },
};

describe('PointPlane', () => {
  it('draws points, segments, labels, divide line and strip', async () => {
    const fixture = TestBed.createComponent(PointPlane);
    fixture.componentRef.setInput('points', [
      { id: 'P1', x: 10, y: 10 },
      { id: 'P2', x: 90, y: 50 },
    ]);
    fixture.componentRef.setInput('state', state);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.pt').length).toBe(2);
    expect(el.querySelector('g.pt.vs-found')).toBeTruthy();
    expect(el.querySelectorAll('line.seg').length).toBe(1);
    expect(el.querySelector('line.divide')).toBeTruthy();
    expect(el.querySelector('rect.strip')).toBeTruthy();
    expect(el.textContent).toContain('h1');
  });

  it('emits plane coordinates on click', async () => {
    const fixture = TestBed.createComponent(PointPlane);
    fixture.componentRef.setInput('points', []);
    fixture.componentRef.setInput('state', { ...state, segments: [] });
    const added: { x: number; y: number }[] = [];
    fixture.componentInstance.add.subscribe((p) => added.push(p));
    await fixture.whenStable();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 640,
        height: 420,
        right: 640,
        bottom: 420,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    // centre of the plotting area → (50, 50)
    svg.dispatchEvent(new MouseEvent('click', { clientX: 320, clientY: 210 }));
    expect(added).toEqual([{ x: 50, y: 50 }]);
  });
});
