import { TestBed } from '@angular/core/testing';
import { LayoutPrefs } from './layout-prefs';

describe('LayoutPrefs', () => {
  beforeEach(() => localStorage.clear());

  it('toggles and persists the sidebar rail', () => {
    const a = TestBed.inject(LayoutPrefs);
    expect(a.sidebarCollapsed()).toBe(false);
    a.toggleSidebar();
    expect(a.sidebarCollapsed()).toBe(true);
    TestBed.resetTestingModule();
    const b = TestBed.inject(LayoutPrefs);
    b.init();
    expect(b.sidebarCollapsed()).toBe(true);
  });
});
