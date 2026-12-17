import { TestBed } from '@angular/core/testing';
import { CodeEditor } from './code-editor';

describe('CodeEditor', () => {
  it('edits, indents with Tab and runs with Ctrl + Enter', async () => {
    const fixture = TestBed.createComponent(CodeEditor);
    fixture.componentRef.setInput('code', 'ab');
    fixture.componentRef.setInput('signature', 'function f() {');
    let runs = 0;
    fixture.componentInstance.run.subscribe(() => runs++);
    await fixture.whenStable();
    const area = (fixture.nativeElement as HTMLElement).querySelector('textarea')!;
    expect(area.value).toBe('ab');
    area.selectionStart = area.selectionEnd = 1;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(fixture.componentInstance.code()).toBe('a  b');
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    expect(runs).toBe(1);
  });
});
