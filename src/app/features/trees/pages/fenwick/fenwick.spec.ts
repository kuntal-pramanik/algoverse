import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FENWICK_SEED } from '../../services/fenwick-engine';
import { FenwickPage } from './fenwick';

describe('FenwickPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders n + 1 tree nodes and both arrays', async () => {
    const fixture = TestBed.createComponent(FenwickPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(FENWICK_SEED.length + 1);
    expect(el.querySelectorAll('array-cells').length).toBe(2);
  });
});
