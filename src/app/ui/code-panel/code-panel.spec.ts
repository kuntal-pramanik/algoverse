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

  it('lets the learner click the lines that run', async () => {
    const fixture = TestBed.createComponent(CodePanel);
    fixture.componentRef.setInput('lines', ['a', '  b', 'never']);
    fixture.componentRef.setInput('runnable', new Set([0, 1]));
    const jumps: number[] = [];
    fixture.componentInstance.lineJump.subscribe((l) => jumps.push(l));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const buttons = el.querySelectorAll<HTMLButtonElement>('button.jump');
    expect([...buttons].map((b) => b.textContent?.trim())).toEqual(['a', 'b']);
    buttons[1].click();
    expect(jumps).toEqual([1]);
    expect(el.textContent).toContain('Click a line');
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

  it('switches to a real-code tab and highlights the lines of the active step', async () => {
    const fixture = TestBed.createComponent(CodePanel);
    fixture.componentRef.setInput('lines', ['loop', '  swap']);
    fixture.componentRef.setInput('active', 1);
    fixture.componentRef.setInput('tabs', [
      {
        id: 'python',
        label: 'Python',
        lines: [
          { text: 'for i in x:', step: 0 },
          { text: '    a, b = b, a', step: 1 },
          { text: '    done = True', step: 1 },
        ],
      },
    ]);
    let copied = '';
    fixture.componentInstance.copyCode.subscribe((t) => (copied = t));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const tabs = el.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect([...tabs].map((t) => t.textContent?.trim())).toEqual(['Pseudocode', 'Python']);
    tabs[1].click();
    await fixture.whenStable();
    expect(fixture.componentInstance.tab()).toBe('python');
    const active = [...el.querySelectorAll('.is-active .txt')].map((x) => x.textContent);
    expect(active).toEqual(['a, b = b, a', 'done = True']);
    (el.querySelector('.copy') as HTMLButtonElement).click();
    expect(copied).toContain('for i in x:');
  });

  it('falls back to pseudocode when the chosen language is not available', async () => {
    const fixture = TestBed.createComponent(CodePanel);
    fixture.componentRef.setInput('lines', ['only pseudo']);
    fixture.componentRef.setInput('tab', 'java');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(el.textContent).toContain('only pseudo');
  });
});
