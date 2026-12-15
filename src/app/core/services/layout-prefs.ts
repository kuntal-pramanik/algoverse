import { DOCUMENT, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { readStored, store } from './storage';

const KEY = 'dsa-sidebar-collapsed';
const ASIDE_KEY = 'dsa-aside';

/** Side panels of a visualizer page that can be folded. */
export type FoldId = 'code' | 'calls' | 'vars';

export const ASIDE_WIDTH = { min: 260, max: 720, initial: 360 } as const;

interface AsidePrefs {
  readonly width: number;
  readonly hidden: boolean;
  readonly folded: readonly FoldId[];
}
/** Class set on <html> (also by the boot script in index.html) so CSS can lay out before Angular runs. */
const ROOT_CLASS = 'sidebar-rail';

/**
 * Shell preferences. Persisted: sidebar rail, width / visibility / folded panels of the side column.
 * Session only: predict mode and code tab.
 */
@Injectable({ providedIn: 'root' })
export class LayoutPrefs {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly doc = inject(DOCUMENT);
  private readonly _collapsed = signal(this.read());
  /** Desktop sidebar shown as a narrow icon rail. */
  readonly sidebarCollapsed = this._collapsed.asReadonly();

  private readonly _aside = signal<AsidePrefs>(this.readAside());
  /** Width in px of the column with code and variables (desktop). */
  readonly asideWidth = computed(() => this._aside().width);
  readonly asideHidden = computed(() => this._aside().hidden);

  isFolded(id: FoldId): boolean {
    return this._aside().folded.includes(id);
  }

  setFolded(id: FoldId, folded: boolean): void {
    this._aside.update((a) => ({
      ...a,
      folded: [...a.folded.filter((f) => f !== id), ...(folded ? [id] : [])],
    }));
    this.saveAside();
  }

  /** Follows the divider while it is dragged; call `saveAside()` when the change is complete. */
  setAsideWidth(width: number): void {
    this._aside.update((a) => ({ ...a, width }));
  }

  setAsideHidden(hidden: boolean): void {
    this._aside.update((a) => ({ ...a, hidden }));
  }

  saveAside(): void {
    if (this.browser) store(ASIDE_KEY, JSON.stringify(this._aside()));
  }

  private readonly _predict = signal(false);
  /**
   * "Predict the next step" mode: visualizers pause at key moments and ask what happens next.
   * Kept for the session only (not stored), so it stays on while moving between topics.
   */
  readonly predictMode = this._predict.asReadonly();

  setPredictMode(on: boolean): void {
    this._predict.set(on);
  }

  private readonly _codeTab = signal('pseudo');
  /** Code tab chosen in the pseudocode panel ("pseudo", "python"…); session only. */
  readonly codeTab = this._codeTab.asReadonly();

  setCodeTab(tab: string): void {
    this._codeTab.set(tab);
  }

  /** Re-reads the stored preference (the initial value is already read on construction). */
  init(): void {
    this._collapsed.set(this.read());
    this.syncRootClass();
  }

  toggleSidebar(): void {
    this.setSidebarCollapsed(!this._collapsed());
  }

  setSidebarCollapsed(collapsed: boolean): void {
    this._collapsed.set(collapsed);
    this.syncRootClass();
    if (!this.browser) return;
    try {
      localStorage.setItem(KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  private read(): boolean {
    if (!this.browser) return false;
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  }

  private readAside(): AsidePrefs {
    const fallback: AsidePrefs = { width: ASIDE_WIDTH.initial, hidden: false, folded: [] };
    if (!this.browser) return fallback;
    try {
      const saved = JSON.parse(readStored(ASIDE_KEY) ?? '{}') as Partial<AsidePrefs>;
      const width = Number(saved.width ?? fallback.width);
      return {
        width:
          width >= ASIDE_WIDTH.min && width <= ASIDE_WIDTH.max ? Math.round(width) : fallback.width,
        hidden: saved.hidden === true,
        folded: Array.isArray(saved.folded) ? saved.folded : [],
      };
    } catch {
      return fallback;
    }
  }

  private syncRootClass(): void {
    this.doc.documentElement.classList.toggle(ROOT_CLASS, this._collapsed());
  }
}
