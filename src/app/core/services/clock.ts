import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Application-wide wall clock. `now` is `null` until `start()` runs in the browser,
 * so server-rendered / prerendered HTML never contains a stale build-time timestamp.
 * Ticks are aligned to the start of each second.
 */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _now = signal<Date | null>(null);
  private timeout: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;

  readonly now = this._now.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Starts ticking (idempotent, browser only). */
  start(): void {
    if (!this.browser || this.timeout !== null || this.interval !== null) return;
    this.tick();
    // first tick on the next whole second, then every second
    this.timeout = setTimeout(
      () => {
        this.timeout = null;
        this.tick();
        this.interval = setInterval(() => this.tick(), 1000);
      },
      1000 - (Date.now() % 1000),
    );
  }

  stop(): void {
    if (this.timeout !== null) clearTimeout(this.timeout);
    if (this.interval !== null) clearInterval(this.interval);
    this.timeout = null;
    this.interval = null;
  }

  private tick(): void {
    this._now.set(new Date());
  }
}
