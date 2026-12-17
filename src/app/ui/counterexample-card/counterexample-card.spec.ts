import { TestBed } from '@angular/core/testing';
import { CounterexampleCard } from './counterexample-card';

describe('CounterexampleCard', () => {
  it('explains the trap and emits load', async () => {
    const fixture = TestBed.createComponent(CounterexampleCard);
    fixture.componentRef.setInput('title', 'Sorted input');
    fixture.componentRef.setInput('why', 'The pivot is always the largest.');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Watch it fail · Sorted input');
    expect(el.textContent).toContain('pivot is always the largest');
    let loaded = 0;
    fixture.componentInstance.loadInput.subscribe(() => loaded++);
    el.querySelector<HTMLButtonElement>('button')!.click();
    expect(loaded).toBe(1);
  });
});
