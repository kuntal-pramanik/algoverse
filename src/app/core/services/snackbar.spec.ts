import { TestBed } from '@angular/core/testing';
import { SnackbarService } from './snackbar';

describe('SnackbarService', () => {
  afterEach(() => vi.useRealTimers());

  it('queues, de-duplicates, caps and auto-dismisses', () => {
    vi.useFakeTimers();
    const s = TestBed.inject(SnackbarService);
    s.show('a');
    s.success('b');
    s.show('a');
    expect(s.snacks().map((x) => x.message)).toEqual(['b', 'a']);
    s.error('c');
    s.show('d');
    expect(s.snacks().length).toBe(3);
    expect(s.snacks().at(-1)?.message).toBe('d');
    vi.advanceTimersByTime(4000);
    expect(s.snacks().length).toBe(0);
  });

  it('keeps sticky snacks until dismissed', () => {
    const s = TestBed.inject(SnackbarService);
    const id = s.show('stay', { duration: 0, tone: 'warning' });
    expect(s.snacks()[0].tone).toBe('warning');
    s.dismiss(id);
    expect(s.snacks().length).toBe(0);
  });
});
