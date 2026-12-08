import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LruCachePage } from './lru-cache';

describe('LruCachePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows the list with sentinels and the hash map, and runs get()', async () => {
    const fixture = TestBed.createComponent(LruCachePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance['store'].player.last();
    await fixture.whenStable();
    expect(el.querySelectorAll('g.node').length).toBe(5); // HEAD + 3 entries + TAIL
    expect(el.querySelectorAll('array-cells .cell').length).toBe(3);
    const getBtn = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('get(key)'),
    )!;
    getBtn.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('get(2) → 20 (hit)');
  });
});
