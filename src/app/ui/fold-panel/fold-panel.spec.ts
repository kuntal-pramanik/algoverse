import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FoldPanel } from './fold-panel';

@Component({
  imports: [FoldPanel],
  template: `<fold-panel heading="Variables"><p>content</p></fold-panel>`,
})
class Host {}

describe('FoldPanel', () => {
  it('folds down to its title and back', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = el.querySelector('button')!;
    expect(el.textContent).toContain('content');
    expect(toggle.getAttribute('aria-label')).toBe('Fold Variables');
    toggle.click();
    await fixture.whenStable();
    expect(el.textContent).not.toContain('content');
    expect(el.textContent).toContain('Variables');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('content');
  });
});
