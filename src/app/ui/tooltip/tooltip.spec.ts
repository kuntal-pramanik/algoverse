import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Tooltip } from './tooltip';

@Component({
  imports: [Tooltip],
  template: `<button tooltip="Play" tooltipHint="Space" tooltipPlacement="bottom">x</button>`,
})
class Host {}

describe('Tooltip', () => {
  afterEach(() => vi.useRealTimers());

  it('shows after a short delay and hides on leave', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    btn.dispatchEvent(new MouseEvent('mouseenter'));
    expect(document.querySelector('.tooltip')).toBeNull();
    vi.advanceTimersByTime(400);
    const tip = document.querySelector('.tooltip');
    expect(tip?.textContent).toContain('Play');
    expect(tip?.querySelector('kbd')?.textContent).toBe('Space');
    expect(tip?.getAttribute('role')).toBe('tooltip');
    btn.dispatchEvent(new MouseEvent('mouseleave'));
    expect(document.querySelector('.tooltip')).toBeNull();
  });

  it('cleans up when the host is destroyed', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    btn.dispatchEvent(new FocusEvent('focusin'));
    fixture.destroy();
    expect(document.querySelector('.tooltip')).toBeNull();
  });
});
