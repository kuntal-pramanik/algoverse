import { TestBed } from '@angular/core/testing';
import { inorderKeys } from '../services/binary-tree';
import { BstStore } from './bst-store';

describe('BstStore', () => {
  let store: BstStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [BstStore] });
    store = TestBed.inject(BstStore);
  });
  afterEach(() => store.player.dispose());

  it('starts populated and renders the model before any operation', () => {
    expect(store.view().nodes.length).toBe(10);
    expect(store.player.total()).toBe(0);
  });

  it('applies operations immediately to the model and loads frames', () => {
    expect(store.insert('45')).toBe(true);
    expect(inorderKeys(store.model().root)).toContain(45);
    expect(store.player.total()).toBeGreaterThan(1);
    expect(store.code()[0]).toContain('insert');
    store.traverse('inorder');
    store.player.last();
    expect(store.view().rows?.[0].cells.length).toBe(11);
  });

  it('validates user input with friendly errors', () => {
    expect(store.insert('')).toBe(false);
    expect(store.error()).toContain('type');
    expect(store.insert('4.5')).toBe(false);
    expect(store.error()).toContain('whole number');
    expect(store.build('3, x, 9')).toBe(false);
    expect(store.build('8, 3, 10')).toBe(true);
    expect(inorderKeys(store.model().root)).toEqual([3, 8, 10]);
    expect(store.error()).toBe('');
  });

  it('clears and resets', () => {
    store.clear();
    expect(store.view().nodes.length).toBe(0);
    expect(store.remove('5')).toBe(false);
    store.reset();
    expect(store.view().nodes.length).toBe(10);
  });
});
