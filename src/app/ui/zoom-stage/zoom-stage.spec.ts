import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZoomStage } from './zoom-stage';

@Component({
  imports: [ZoomStage],
  template: `<zoom-stage [frame]="frame()">
    <button class="inside" type="button" (click)="clicks = clicks + 1">{{ frame() }}</button>
  </zoom-stage>`,
})
class Host {
  readonly frame = signal('first');
  clicks = 0;
}

describe('ZoomStage', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (name: string) => el.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!;
    const stage = () => el.querySelector('zoom-stage')!;
    const content = () => el.querySelector<HTMLElement>('.content')!;
    return { fixture, el, button, stage, content };
  }

  it('zooms the drawing in steps and back to fit, freezing its width meanwhile', async () => {
    const { fixture, el, button, stage, content } = await render();
    expect(button('Actual size').disabled).toBe(true);
    expect(el.querySelector('.minimap')).toBeNull();

    button('Zoom in').click();
    await fixture.whenStable();
    expect(stage().classList).toContain('zoomed');
    expect(content().style.zoom).toBe('1.5');
    expect(el.querySelector('.level .value')?.textContent?.trim()).toBe('150%');
    button('Zoom in').click();
    await fixture.whenStable();
    expect(content().style.zoom).toBe('2');

    button('Actual size').click();
    await fixture.whenStable();
    expect(stage().classList).not.toContain('zoomed');
    expect(content().style.zoom).toBe('');
    expect(content().style.width).toBe('');
  });

  it('zooms out to 90, 75 and 50 % to show all of a tall drawing, without a minimap', async () => {
    const { fixture, el, button, stage, content } = await render();
    el.querySelector<HTMLButtonElement>('.level .trigger')!.click(); // open the level list
    await fixture.whenStable();
    const options = () => [...el.querySelectorAll<HTMLElement>('.level [role="option"]')];
    const levels = options().map((o) => o.textContent?.trim());
    expect(levels.slice(0, 4)).toEqual(['50%', '75%', '90%', '100%']);
    for (const want of ['0.9', '0.75', '0.5']) {
      button('Zoom out').click();
      await fixture.whenStable();
      expect(content().style.zoom).toBe(want);
    }
    expect(button('Zoom out').disabled).toBe(true);
    expect(stage().classList).toContain('shrunk');
    expect(el.querySelector('.minimap')).toBeNull();

    el.querySelector<HTMLButtonElement>('.level .trigger')!.click();
    await fixture.whenStable();
    options()[1].click(); // straight to 75 % from the list
    await fixture.whenStable();
    expect(content().style.zoom).toBe('0.75');
  });

  it('shows a live, inert miniature of the drawing while zoomed in', async () => {
    const { fixture, el, button } = await render();
    button('Zoom in').click();
    await fixture.whenStable();
    const shot = () => el.querySelector('.minimap .shot')!;
    expect(shot().querySelector('.inside')?.textContent).toBe('first');
    expect(shot().firstElementChild!.hasAttribute('inert')).toBe(true);
    expect(el.querySelector('.minimap .lens')).toBeTruthy();

    fixture.componentInstance.frame.set('second'); // a new step redraws the miniature
    await fixture.whenStable();
    expect(shot().querySelector('.inside')?.textContent).toBe('second');
  });

  it('keeps clicks in the drawing working, but not the click that ends a drag', async () => {
    const { fixture, el, button } = await render();
    const inside = el.querySelector<HTMLButtonElement>('.content .inside')!;
    inside.click();
    expect(fixture.componentInstance.clicks).toBe(1);

    button('Zoom in').click();
    await fixture.whenStable();
    const port = el.querySelector<HTMLElement>('.port')!;
    const send = (type: string, clientX: number) =>
      port.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), {
          pointerId: 1,
          button: 0,
          clientX,
          clientY: 0,
        }),
      );
    send('pointerdown', 100);
    send('pointermove', 60);
    send('pointerup', 60);
    inside.click();
    expect(fixture.componentInstance.clicks).toBe(1);
    inside.click(); // the next plain click counts again
    expect(fixture.componentInstance.clicks).toBe(2);
  });
});
