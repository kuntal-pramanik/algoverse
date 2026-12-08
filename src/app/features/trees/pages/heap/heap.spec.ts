import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeapPage } from './heap';

describe('HeapPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows tree and array views of the seeded heap', async () => {
    const fixture = TestBed.createComponent(HeapPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(9);
    expect(el.querySelectorAll('array-cells .cell').length).toBe(9);
    expect(el.textContent).toContain('Extract min');
  });
});
