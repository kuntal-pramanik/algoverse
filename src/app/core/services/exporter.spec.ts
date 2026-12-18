import { TestBed } from '@angular/core/testing';
import { StepPlayer } from '../../shared/player/step-player';
import { ExportService, pickSteps } from './exporter';

describe('ExportService', () => {
  it('records every step of short runs and spreads long ones', () => {
    expect(pickSteps(4)).toEqual([0, 1, 2, 3]);
    const long = pickSteps(1000, 11);
    expect([long.length, long[0], long.at(-1)]).toEqual([11, 0, 999]);
    expect(new Set(long).size).toBe(11);
  });

  it('stops recording and returns to the current step when cancelled', async () => {
    const player = new StepPlayer<number>();
    player.load(Array.from({ length: 40 }, (_, state) => ({ state, note: '' })));
    player.seek(7);
    const el = document.createElement('div');
    const never = () => expect.unreachable();
    expect(await TestBed.inject(ExportService).gif(el, player, 'x', never, () => true)).toBe(false);
    expect(player.index()).toBe(7);
  });

  it('saves an SVG that carries the theme, the styles and the content', async () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '.probe { color: red; }';
    const el = document.body.appendChild(document.createElement('div'));
    el.innerHTML = '<p class="probe">5 &lt; 7</p>';
    document.documentElement.classList.add('light');
    let blob: Blob | undefined;
    const [create, revoke] = [URL.createObjectURL, URL.revokeObjectURL];
    URL.createObjectURL = (b: Blob) => ((blob = b), 'blob:x');
    URL.revokeObjectURL = () => undefined;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await TestBed.inject(ExportService).svg(el, 'bubble-step-1');
    const text = await new Promise<string>((done) => {
      const r = new FileReader();
      r.onload = () => done(String(r.result));
      r.readAsText(blob!);
    });
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
    expect(svg.querySelector('parsererror')).toBeNull();
    expect(svg.documentElement.getAttribute('class')).toContain('light');
    expect(text).toContain('.probe');
    expect(svg.querySelector('.probe')?.textContent).toBe('5 < 7');
    expect(click).toHaveBeenCalled();
    click.mockRestore();
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
    document.documentElement.classList.remove('light');
    el.remove();
    style.remove();
  });
});
