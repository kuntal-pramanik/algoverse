import { TestBed } from '@angular/core/testing';
import { ClockService } from './clock';

describe('ClockService', () => {
  afterEach(() => vi.useRealTimers());

  it('is empty until started, then ticks every second', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 15, 29, 13, 400));
    const clock = TestBed.inject(ClockService);
    expect(clock.now()).toBeNull();

    clock.start();
    expect(clock.now()?.getSeconds()).toBe(13);

    vi.advanceTimersByTime(600); // aligned to the next whole second
    expect(clock.now()?.getSeconds()).toBe(14);

    vi.advanceTimersByTime(2000);
    expect(clock.now()?.getSeconds()).toBe(16);

    clock.stop();
    vi.advanceTimersByTime(5000);
    expect(clock.now()?.getSeconds()).toBe(16);
  });

  it('start() is idempotent', () => {
    vi.useFakeTimers();
    const clock = TestBed.inject(ClockService);
    const spy = vi.spyOn(globalThis, 'setTimeout');
    clock.start();
    clock.start();
    expect(spy).toHaveBeenCalledTimes(1);
    clock.stop();
  });
});
