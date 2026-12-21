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

  it('remembers the side column: width, hidden, folded panels', () => {
    const a = TestBed.inject(LayoutPrefs);
    expect([a.asideWidth(), a.asideHidden(), a.isFolded('vars')]).toEqual([360, false, false]);
    a.setAsideWidth(480);
    a.setAsideHidden(true);
    a.setFolded('vars', true);
    a.setFolded('code', true);
    a.setFolded('code', false);
    a.saveAside();
    TestBed.resetTestingModule();
    const b = TestBed.inject(LayoutPrefs);
    expect([b.asideWidth(), b.asideHidden()]).toEqual([480, true]);
    expect([b.isFolded('vars'), b.isFolded('code')]).toEqual([true, false]);
  });

  it('ignores a broken stored value', () => {
    for (const bad of ['{', '{"width":99999,"folded":3}', 'null']) {
      localStorage.setItem('dsa-aside', bad);
      TestBed.resetTestingModule();
      const prefs = TestBed.inject(LayoutPrefs);
      expect([prefs.asideWidth(), prefs.isFolded('code')]).toEqual([360, false]);
    }
  });
});
