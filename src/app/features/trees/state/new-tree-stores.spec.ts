import { TestBed } from '@angular/core/testing';
import { BTreeStore } from './b-tree-store';
import { FenwickStore } from './fenwick-store';
import { LcaStore } from './lca-store';

describe('FenwickStore', () => {
  it('queries, updates and validates', () => {
    TestBed.configureTestingModule({ providers: [FenwickStore] });
    const s = TestBed.inject(FenwickStore);
    expect(s.player.total()).toBeGreaterThan(2);
    expect(s.range('3', '9')).toBe(true);
    expect(s.range('9', '3')).toBe(false);
    expect(s.error()).toContain('left to right');
    expect(s.prefix('0')).toBe(false);
    expect(s.update('2', '50')).toBe(true);
    expect(s.model().values[2]).toBe(50);
    expect(s.build('1, 2, 3, 4')).toBe(true);
    expect(s.n()).toBe(4);
    s.player.dispose();
  });
});

describe('BTreeStore', () => {
  it('inserts, searches, changes order and validates', () => {
    TestBed.configureTestingModule({ providers: [BTreeStore] });
    const s = TestBed.inject(BTreeStore);
    expect(s.player.total()).toBeGreaterThan(2);
    const before = s.count();
    expect(s.insert('15')).toBe(true);
    expect(s.count()).toBe(before + 1);
    expect(s.insert('15')).toBe(false);
    expect(s.error()).toContain('already');
    expect(s.insert('abc')).toBe(false);
    expect(s.search('15')).toBe(true);
    s.setOrder(5);
    expect(s.order()).toBe(5);
    expect(s.count()).toBe(before + 1);
    expect(s.build('4, 8, 15, 16, 23, 42')).toBe(true);
    expect(s.count()).toBe(6);
    s.player.dispose();
  });
});

describe('LcaStore', () => {
  it('answers queries and rejects missing keys', () => {
    TestBed.configureTestingModule({ providers: [LcaStore] });
    const s = TestBed.inject(LcaStore);
    expect(s.query('5', '35')).toBe(true);
    expect(s.query('5', '999')).toBe(false);
    expect(s.error()).toContain('not in the tree');
    s.setMethod('lifting');
    expect(s.query('15', '25')).toBe(true);
    expect(s.code()[0]).toContain('up[0]');
    expect(s.build('8, 4, 12, 2, 6')).toBe(true);
    expect(s.keys()).toEqual([2, 4, 6, 8, 12]);
    s.player.dispose();
  });
});
