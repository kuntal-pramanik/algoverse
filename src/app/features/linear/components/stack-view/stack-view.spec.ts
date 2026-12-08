import { TestBed } from '@angular/core/testing';
import { StackView } from './stack-view';

describe('StackView', () => {
  it('renders plates, slots, top pointer and scan strip', async () => {
    const fixture = TestBed.createComponent(StackView);
    fixture.componentRef.setInput('items', [
      { id: 1, value: 4 },
      { id: 2, value: 9, state: 'new' },
    ]);
    fixture.componentRef.setInput('capacity', 5);
    fixture.componentRef.setInput('scan', { text: '(]', index: 1, verdict: 'bad' });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.plate').length).toBe(2);
    expect(el.querySelectorAll('.slot').length).toBe(5);
    expect(el.querySelector('.top')?.textContent).toContain('top = 1');
    expect(el.querySelector('.ch.cur')?.textContent).toContain(']');
    expect(el.textContent).toContain('Not balanced');
  });
});
