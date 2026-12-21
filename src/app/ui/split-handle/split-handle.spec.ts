import { TestBed } from '@angular/core/testing';
import { SplitHandle } from './split-handle';

describe('SplitHandle', () => {
  async function render() {
    const fixture = TestBed.createComponent(SplitHandle);
    fixture.componentRef.setInput('width', 360);
    await fixture.whenStable();
    let settled = 0;
    fixture.componentInstance.settled.subscribe(() => settled++);
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, handle: fixture.componentInstance, el, settled: () => settled };
  }
  const pointer = (type: string, clientX: number) =>
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, button: 0 });

  it('follows the pointer and keeps the width within its limits', async () => {
    const { handle, el, settled } = await render();
    const bar = el.querySelector('.bar')!;
    bar.dispatchEvent(pointer('pointermove', 100));
    expect(handle.width()).toBe(360); // not dragging yet
    bar.dispatchEvent(pointer('pointerdown', 500));
    bar.dispatchEvent(pointer('pointermove', 440));
    expect(handle.width()).toBe(420);
    bar.dispatchEvent(pointer('pointermove', -900));
    expect(handle.width()).toBe(720);
    expect(settled()).toBe(0);
    bar.dispatchEvent(pointer('pointerup', 0));
    expect(settled()).toBe(1);
    bar.dispatchEvent(new Event('dblclick'));
    expect(handle.width()).toBe(360);
  });

  it('works with the keyboard without moving the page through its steps', async () => {
    const { handle, el } = await render();
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    document.body.appendChild(el);
    const press = (key: string) =>
      el.querySelector('.bar')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('ArrowLeft');
    expect(handle.width()).toBe(384);
    press('End');
    expect(handle.width()).toBe(720);
    expect(outside).not.toHaveBeenCalled();
    press('a');
    expect(outside).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outside);
    el.remove();
  });

  it('hides and shows the column', async () => {
    const { fixture, handle, el } = await render();
    el.querySelector<HTMLButtonElement>('.fold')!.click();
    await fixture.whenStable();
    expect(handle.collapsed()).toBe(true);
    expect(el.querySelector('.bar')).toBeNull();
    expect(el.querySelector('.fold')!.getAttribute('aria-label')).toBe('Show the side panel');
  });
});
