import { signal } from '@angular/core';
import { Box, MAX_ZOOM, ZoomView } from './zoom-view';

describe('ZoomView', () => {
  const full = signal<Box>({ x: 0, y: 0, w: 400, h: 200 });
  beforeEach(() => full.set({ x: 0, y: 0, w: 400, h: 200 }));

  it('zooms around a point that stays where it is', () => {
    const v = new ZoomView(full);
    expect(v.box()).toEqual(full());
    v.by(2, { x: 100, y: 50 });
    // the point was at 25 % of the view and still is
    expect(v.box()).toEqual({ x: 50, y: 25, w: 200, h: 100 });
  });

  it('pans without leaving the drawing', () => {
    const v = new ZoomView(full);
    v.pan(50, 0);
    expect(v.box()).toEqual(full());
    v.by(2);
    v.pan(30, -10);
    expect(v.box().x).toBeCloseTo(130);
    expect(v.box().y).toBeCloseTo(40);
    v.pan(9999, 9999);
    expect(v.box()).toEqual({ x: 200, y: 100, w: 200, h: 100 });
    v.pan(-10, 0);
    expect(v.box().x).toBeCloseTo(190);
  });

  it('limits the zoom, fits again and follows a growing drawing', () => {
    const v = new ZoomView(full);
    v.by(100);
    expect(v.zoom()).toBe(MAX_ZOOM);
    v.by(0.0001);
    expect(v.zoom()).toBe(1);
    v.by(2);
    full.set({ x: 0, y: 0, w: 800, h: 200 });
    expect(v.box()).toEqual({ x: 200, y: 50, w: 400, h: 100 });
    v.fit();
    expect(v.box()).toEqual(full());
  });

  it('centres on a point, kept inside the drawing', () => {
    const v = new ZoomView(full);
    v.by(4);
    v.centreOn(300, 100);
    expect(v.box()).toEqual({ x: 250, y: 75, w: 100, h: 50 });
    v.centreOn(1000, -50);
    expect(v.box()).toEqual({ x: 300, y: 0, w: 100, h: 50 });
  });
});
