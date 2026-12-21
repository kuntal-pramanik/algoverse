import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

const STORAGE_KEY = 'dsa-progress';

/** Remembers which topics the learner has opened (per browser, localStorage). */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _visited = signal<ReadonlySet<string>>(new Set());
  private readonly _last = signal<string | null>(null);

  readonly visited = this._visited.asReadonly();
  /** Most recently opened topic id. */
  readonly last = this._last.asReadonly();
  readonly count = computed(() => this._visited().size);
  /** Opened topics, newest first (the search overlay offers them again). */
  readonly recent = computed(() => [...this._visited()].reverse());

  /** Loads stored progress – call once in the browser. */
  init(): void {
    if (!this.browser) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { visited?: string[]; last?: string | null };
      // merge: a page may already have marked itself visited before init ran
      this._visited.update((s) => new Set([...(data.visited ?? []), ...s]));
      this._last.update((l) => l ?? data.last ?? null);
      this.save();
    } catch {
      /* corrupt or blocked storage – start fresh */
    }
  }

  isVisited(topicId: string): boolean {
    return this._visited().has(topicId);
  }

  markVisited(topicId: string): void {
    this._last.set(topicId);
    // the set keeps its insertion order: re-adding moves the topic to the end
    this._visited.update((s) => new Set([...[...s].filter((id) => id !== topicId), topicId]));
    this.save();
  }

  reset(): void {
    this._visited.set(new Set());
    this._last.set(null);
    this.save();
  }

  private save(): void {
    if (!this.browser) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ visited: [...this._visited()], last: this._last() }),
      );
    } catch {
      /* storage unavailable – keep in memory */
    }
  }
}
