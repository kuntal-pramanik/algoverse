import { TestBed } from '@angular/core/testing';
import { SortInput } from './sort-input';

describe('SortInput', () => {
  it('emits parsed custom values and validates', async () => {
    const fixture = TestBed.createComponent(SortInput);
    fixture.componentRef.setInput('size', 10);
    fixture.componentRef.setInput('preset', 'random');
    const emitted: number[][] = [];
    fixture.componentInstance.custom.subscribe((v) => emitted.push(v));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input[aria-label="Custom values"]') as HTMLInputElement;
    field.value = '9';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(emitted.length).toBe(0);
    expect(el.textContent).toContain('at least two');
    field.value = '9, 4, 7';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(emitted).toEqual([[9, 4, 7]]);
  });
});
