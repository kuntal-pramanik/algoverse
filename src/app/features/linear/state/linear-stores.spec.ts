import { TestBed } from '@angular/core/testing';
import { ArrayStore } from './array-store';
import { DequeStore } from './deque-store';
import { LinkedListStore } from './linked-list-store';
import { QueueStore } from './queue-store';
import { StackStore } from './stack-store';

describe('linear stores', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [ArrayStore, StackStore, QueueStore, DequeStore, LinkedListStore],
    }),
  );

  it('ArrayStore plays a demo and applies ops to the model immediately', () => {
    const s = TestBed.inject(ArrayStore);
    expect(s.player.total()).toBeGreaterThan(1);
    expect(s.model().items.map((i) => i.value)).toContain(99);
    s.delete(0);
    expect(s.size()).toBe(7);
    expect(s.log()[0].label).toBe('delete(0)');
    s.load([1, 2]);
    expect(s.view().cells.map((c) => c.value)).toEqual([1, 2]);
    expect(s.player.total()).toBe(0);
    s.player.dispose();
  });

  it('StackStore tracks empty/full', () => {
    const s = TestBed.inject(StackStore);
    s.load([], 2);
    expect(s.empty()).toBe(true);
    s.push(1);
    s.push(2);
    expect(s.full()).toBe(true);
    s.player.last();
    expect(s.view().items.length).toBe(2);
    s.player.dispose();
  });

  it('QueueStore keeps order when switching mode', () => {
    const s = TestBed.inject(QueueStore);
    s.dequeue();
    s.setMode('linear');
    expect(s.mode()).toBe('linear');
    expect(
      s
        .model()
        .slots.filter(Boolean)
        .map((x) => x!.value),
    ).toEqual([18, 9, 27, 14]);
    s.player.dispose();
  });

  it('DequeStore and LinkedListStore apply ops', () => {
    const d = TestBed.inject(DequeStore);
    d.run('pushBack', 5);
    expect(d.model().items.at(-1)!.value).toBe(5);
    const l = TestBed.inject(LinkedListStore);
    l.setMode('doubly');
    l.insertTail(50);
    l.reverse();
    expect(l.model().items[0].value).toBe(50);
    d.player.dispose();
    l.player.dispose();
  });
});
