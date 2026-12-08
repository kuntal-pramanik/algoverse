import { TestBed } from '@angular/core/testing';
import { GraphEditor } from './graph-editor';

describe('GraphEditor', () => {
  it('prefills, emits on submit and on example click, shows errors', async () => {
    const fixture = TestBed.createComponent(GraphEditor);
    fixture.componentRef.setInput('initial', 'A-B 1');
    fixture.componentRef.setInput('error', 'Oops');
    const emitted: string[] = [];
    fixture.componentInstance.apply.subscribe((t) => emitted.push(t));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const area = el.querySelector('textarea')!;
    expect(area.value).toBe('A-B 1');
    area.value = 'X-Y 2';
    area.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(emitted).toEqual(['X-Y 2']);
    (el.querySelectorAll('button[type="button"]')[0] as HTMLButtonElement).click();
    expect(emitted[1]).toContain('A-B 4');
    expect(el.textContent).toContain('Oops');
  });
});
