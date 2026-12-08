import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type SnackTone = 'info' | 'success' | 'warning' | 'error';

export interface SnackAction {
  readonly label: string;
  readonly run: () => void;
}

export interface Snack {
  readonly id: number;
  readonly message: string;
  readonly tone: SnackTone;
  readonly action?: SnackAction;
}

export interface SnackOptions {
  readonly tone?: SnackTone;
  /** Auto-dismiss after ms (0 keeps it until dismissed). Default 3200. */
  readonly duration?: number;
  readonly action?: SnackAction;
}

const MAX_VISIBLE = 3;

/** Application-wide toast queue rendered by `layout/snackbar-host`. */
@Injectable({ providedIn: 'root' })
export class SnackbarService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _snacks = signal<readonly Snack[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  readonly snacks = this._snacks.asReadonly();

  show(message: string, options: SnackOptions = {}): number {
    const id = this.nextId++;
    const snack: Snack = { id, message, tone: options.tone ?? 'info', action: options.action };
    this._snacks.update((list) => {
      // drop an identical message that's already on screen, keep the newest few
      const rest = list.filter((s) => s.message !== message);
      const dropped = rest.slice(0, Math.max(0, rest.length - (MAX_VISIBLE - 1)));
      dropped.forEach((s) => this.clearTimer(s.id));
      return [...rest.slice(dropped.length), snack];
    });
    const duration = options.duration ?? 3200;
    if (this.browser && duration > 0) {
      this.timers.set(
        id,
        setTimeout(() => this.dismiss(id), duration),
      );
    }
    return id;
  }

  success(message: string, options: Omit<SnackOptions, 'tone'> = {}): number {
    return this.show(message, { ...options, tone: 'success' });
  }

  error(message: string, options: Omit<SnackOptions, 'tone'> = {}): number {
    return this.show(message, { ...options, tone: 'error' });
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this._snacks.update((list) => list.filter((s) => s.id !== id));
  }

  clear(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this._snacks.set([]);
  }

  private clearTimer(id: number): void {
    const t = this.timers.get(id);
    if (t !== undefined) clearTimeout(t);
    this.timers.delete(id);
  }
}
