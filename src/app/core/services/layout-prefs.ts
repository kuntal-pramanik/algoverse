import { DOCUMENT, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

const KEY = 'dsa-sidebar-collapsed';
/** Class set on <html> (also by the boot script in index.html) so CSS can lay out before Angular runs. */
const ROOT_CLASS = 'sidebar-rail';

/** Persisted shell preferences (desktop sidebar rail). */
@Injectable({ providedIn: 'root' })
export class LayoutPrefs {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly doc = inject(DOCUMENT);
  private readonly _collapsed = signal(this.read());
  /** Desktop sidebar shown as a narrow icon rail. */
  readonly sidebarCollapsed = this._collapsed.asReadonly();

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

  private syncRootClass(): void {
    this.doc.documentElement.classList.toggle(ROOT_CLASS, this._collapsed());
  }
}
