import { TestBed } from '@angular/core/testing';
import { CodePanel } from './code-panel';

describe('CodePanel', () => {
  it('highlights the active line and keeps indentation as padding', async () => {
    const fixture = TestBed.createComponent(CodePanel);
    fixture.componentRef.setInput('lines', ['a', '    b', 'c']);
    fixture.componentRef.setInput('active', 1);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const active = el.querySelector('.is-active .txt') as HTMLElement;
    expect(active.textContent).toBe('b');
    expect(active.style.paddingLeft).toBe('4ch');
  });

  it('emits the whole listing on copy', async () => {
    const fixture = TestBed.createComponent(CodePanel);
    fixture.componentRef.setInput('lines', ['x', '  y']);
    let copied = '';
    fixture.componentInstance.copyCode.subscribe((t) => (copied = t));
    await fixture.whenStable();
    ((fixture.nativeElement as HTMLElement).querySelector('.copy') as HTMLButtonElement).click();
    expect(copied).toBe('x\n  y');
  });
});
