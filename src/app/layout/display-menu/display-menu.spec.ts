import { TestBed } from '@angular/core/testing';
import { ThemeService } from '../../core/services/theme';
import { DisplayMenu } from './display-menu';

describe('DisplayMenu', () => {
  beforeEach(() => localStorage.clear());

  it('switches contrast and palette, opens the shortcuts and closes outside', async () => {
    const fixture = TestBed.createComponent(DisplayMenu);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const theme = TestBed.inject(ThemeService);
    const trigger = el.querySelector('button')!;
    trigger.click();
    await fixture.whenStable();
    const [contrast, safe, keys] = el.querySelectorAll<HTMLButtonElement>('.item');
    contrast.click();
    safe.click();
    await fixture.whenStable();
    expect([theme.highContrast(), theme.colorSafe()]).toEqual([true, true]);
    expect(contrast.getAttribute('aria-checked')).toBe('true');
    contrast.click();
    safe.click();

    let asked = false;
    fixture.componentInstance.shortcuts.subscribe(() => (asked = true));
    keys.click();
    await fixture.whenStable();
    expect(asked).toBe(true);
    expect(el.querySelector('.menu')).toBeNull();

    trigger.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(el.querySelector('.menu')).toBeNull();
  });
});
