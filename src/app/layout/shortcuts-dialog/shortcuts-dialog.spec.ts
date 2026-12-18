import { TestBed } from '@angular/core/testing';
import { ShortcutsDialog } from './shortcuts-dialog';

describe('ShortcutsDialog', () => {
  it('lists shortcuts and timeline marks, keeps keys to itself and closes with Escape', async () => {
    const fixture = TestBed.createComponent(ShortcutsDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    expect(el.querySelector('[role=dialog]')).toBeNull();
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    const dialog = el.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Play / pause');
    expect(el.querySelectorAll('.tick').length).toBe(4);
    expect(document.activeElement?.textContent).toBe('Close');

    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    const press = (key: string) =>
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('ArrowRight');
    expect(fixture.componentInstance.open()).toBe(true);
    press('Escape');
    expect(fixture.componentInstance.open()).toBe(false);
    expect(outside).not.toHaveBeenCalled();
    document.removeEventListener('keydown', outside);
    el.remove();
  });
});
