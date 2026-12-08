import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SegmentTreePage } from './segment-tree';

describe('SegmentTreePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders 2n − 1 nodes and the array', async () => {
    const fixture = TestBed.createComponent(SegmentTreePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(15);
    expect(el.querySelectorAll('array-cells .cell').length).toBe(8);
  });
});
