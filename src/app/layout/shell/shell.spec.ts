import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Shell } from './shell';

describe('Shell', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('opens the command palette with Ctrl+K', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('names the contributors first, then the project, in the footer', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const lines = [...(fixture.nativeElement as HTMLElement).querySelectorAll('footer p')];
    const links = [...lines[0].querySelectorAll('a')];
    expect(links.map((a) => a.textContent)).toEqual(['Kuntal Pramanik', 'Joy Kumar Sarkar']);
    expect(links[1].href).toBe('https://github.com/JoyKumarSarkar');
    expect(lines[1].textContent).toContain('AlgoVerse');
  });

  it('opens the shortcut list with ?, but not while typing', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const dialog = () => el.querySelector('[aria-label="Keyboard shortcuts"]');
    const field = document.body.appendChild(document.createElement('input'));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
    await fixture.whenStable();
    expect(dialog()).toBeNull();
    field.remove();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));
    await fixture.whenStable();
    expect(dialog()).toBeTruthy();
  });
});
