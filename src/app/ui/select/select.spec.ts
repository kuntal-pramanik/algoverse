import { TestBed } from '@angular/core/testing';
import { Select } from './select';

describe('Select', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
    { value: 'c', label: 'Gamma', hint: '3' },
  ];

  async function setup(value: string | null = 'a') {
    const fixture = TestBed.createComponent(Select<string>);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('value', value ?? undefined);
    fixture.componentRef.setInput('label', 'Letters');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector('.trigger') as HTMLButtonElement;
    return { fixture, el, trigger };
  }

  it('shows the selected label and opens a listbox on click', async () => {
    const { fixture, el, trigger } = await setup();
    expect(trigger.textContent).toContain('Alpha');
    expect(trigger.getAttribute('aria-label')).toBe('Letters');
    trigger.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[role="option"]').length).toBe(3);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    (el.querySelectorAll('[role="option"]')[1] as HTMLElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('b');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('supports keyboard navigation and type-ahead', async () => {
    const { fixture, el, trigger } = await setup();
    const key = (k: string) =>
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowDown'); // opens
    await fixture.whenStable();
    key('ArrowDown');
    key('ArrowDown');
    key('Enter');
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('c');
    key('b'); // closed type-ahead selects directly
    expect(fixture.componentInstance.value()).toBe('b');
    key('ArrowDown');
    await fixture.whenStable();
    key('Escape');
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('right-aligns the panel when it would overflow the viewport', async () => {
    const { fixture, el, trigger } = await setup();
    const vw = document.documentElement.clientWidth || 1024;
    el.getBoundingClientRect = () =>
      ({ left: vw - 60, right: vw - 4, top: 10, bottom: 40, width: 56, height: 30 }) as DOMRect;
    trigger.click();
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')?.classList.contains('end')).toBe(true);
  });

  it('opens in the top layer, at window coordinates, on the side with room', async () => {
    const { fixture, el, trigger } = await setup();
    const shown = vi.fn();
    const proto = HTMLElement.prototype as { showPopover?: unknown };
    const original = proto.showPopover;
    proto.showPopover = shown;
    let top = 100;
    el.getBoundingClientRect = () =>
      ({ left: 20, right: 100, top, bottom: top + 30, width: 80, height: 30 }) as DOMRect;
    trigger.click();
    await fixture.whenStable();
    const list = el.querySelector<HTMLElement>('[role="listbox"]')!;
    expect(list.getAttribute('popover')).toBe('manual');
    expect(shown).toHaveBeenCalledTimes(1);
    expect([list.style.left, list.style.top]).toEqual(['20px', '136px']);

    top = 60; // a box around the trigger scrolled: the panel follows
    document.body.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(list.style.top).toBe('96px');

    top = window.innerHeight - 40; // no room below: opens upward
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    expect(list.classList).toContain('up');
    expect(list.style.top).toBe('');
    expect(parseFloat(list.style.bottom)).toBe(46);
    proto.showPopover = original;
  });

  it('shows a placeholder and closes on outside click', async () => {
    const { fixture, el, trigger } = await setup(null);
    expect(trigger.textContent).toContain('Select…');
    trigger.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });
});
