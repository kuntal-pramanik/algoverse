import { TestBed } from '@angular/core/testing';
import { BloomStore, LruStore } from './cache-stores';

describe('LruStore', () => {
  it('starts with an eviction and supports get/put/capacity with validation', () => {
    TestBed.configureTestingModule({ providers: [LruStore] });
    const s = TestBed.inject(LruStore);
    expect(s.message()).toContain('evicted key 1');
    expect(s.get('2')).toBe(true);
    expect(s.message()).toContain('hit');
    expect(s.get('1')).toBe(true);
    expect(s.message()).toContain('miss');
    expect(s.hitRate()).toBe(50);
    expect(s.put('x', '1')).toBe(false);
    expect(s.error()).toContain('whole number');
    expect(s.setCapacity('99')).toBe(false);
    expect(s.setCapacity('2')).toBe(true);
    expect(s.size()).toBe(0);
    s.player.dispose();
  });
});

describe('BloomStore', () => {
  it('inserts, queries, reconfigures and validates words', () => {
    TestBed.configureTestingModule({ providers: [BloomStore] });
    const s = TestBed.inject(BloomStore);
    expect(s.n()).toBe(5);
    expect(s.query('cat')).toBe(true);
    expect(s.message()).toContain('probably');
    expect(s.insert('hello world')).toBe(false);
    expect(s.error()).toContain('letters and digits');
    expect(s.insert('Zebra')).toBe(true);
    expect(s.model().items).toContain('zebra');
    expect(s.configure('4', '3')).toBe(false);
    expect(s.configure('32', '2')).toBe(true);
    expect(s.model().m).toBe(32);
    expect(s.n()).toBe(6);
    s.reset();
    expect(s.n()).toBe(0);
    expect(s.demoFalsePositive()).toBe(false);
    s.player.dispose();
  });
});
