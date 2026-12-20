import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService } from './theme';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('light');
  });

  it('toggles the light class and persists the choice', () => {
    const service = TestBed.inject(ThemeService);
    const doc = TestBed.inject(DOCUMENT);
    expect(service.theme()).toBe('dark');
    service.toggle();
    expect(service.theme()).toBe('light');
    expect(doc.documentElement.classList.contains('light')).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    service.toggle();
    expect(doc.documentElement.classList.contains('light')).toBe(false);
  });

  it('remembers high contrast and colour-blind safe colours', () => {
    const root = document.documentElement;
    const a = TestBed.inject(ThemeService);
    a.setHighContrast(true);
    a.setColorSafe(true);
    expect(root.classList.contains('high-contrast')).toBe(true);
    expect(root.classList.contains('color-safe')).toBe(true);
    root.classList.remove('high-contrast', 'color-safe');
    TestBed.resetTestingModule();
    const b = TestBed.inject(ThemeService);
    b.init();
    expect([b.highContrast(), b.colorSafe()]).toEqual([true, true]);
    b.setHighContrast(false);
    b.setColorSafe(false);
    expect(root.className).not.toContain('high-contrast');
  });

  it('restores the stored theme on init without rewriting storage', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const service = TestBed.inject(ThemeService);
    service.init();
    expect(service.theme()).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });
});
