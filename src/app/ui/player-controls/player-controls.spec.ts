import { TestBed } from '@angular/core/testing';
import { StepPlayer } from '../../shared/player/step-player';
import { PlayerControls } from './player-controls';

describe('PlayerControls', () => {
  it('drives the player', async () => {
    const player = new StepPlayer<number>();
    player.load([0, 1, 2].map((state) => ({ state, note: '' })));
    const fixture = TestBed.createComponent(PlayerControls);
    fixture.componentRef.setInput('player', player);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[aria-label="Next step"]') as HTMLButtonElement).click();
    expect(player.index()).toBe(1);
    await fixture.whenStable();
    expect(el.textContent).toContain('2 / 3');
  });

  it('jumps to a mark on the timeline', async () => {
    const player = new StepPlayer<number>();
    player.load([0, 1, 2, 3, 4].map((state) => ({ state, note: '' })));
    const fixture = TestBed.createComponent(PlayerControls);
    fixture.componentRef.setInput('player', player);
    fixture.componentRef.setInput('markers', [{ index: 3, kind: 'swap' }]);
    await fixture.whenStable();
    const tick = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.tick')!;
    expect(tick.style.getPropertyValue('--at')).toBe('0.75');
    expect(tick.getAttribute('aria-label')).toBe('Step 4: swap or move');
    tick.click();
    expect(player.index()).toBe(3);
  });

  it('draws bookmarks as flags that jump to their step', async () => {
    const player = new StepPlayer<number>();
    player.load([0, 1, 2, 3, 4].map((state) => ({ state, note: '' })));
    const fixture = TestBed.createComponent(PlayerControls);
    fixture.componentRef.setInput('player', player);
    fixture.componentRef.setInput('pins', [
      { index: 2, text: 'pivot' },
      { index: 9, text: 'not in this run' },
    ]);
    await fixture.whenStable();
    const pins = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.pin');
    expect(pins.length).toBe(1);
    expect(pins[0].getAttribute('aria-label')).toBe('Bookmark, step 3: pivot');
    pins[0].click();
    expect(player.index()).toBe(2);
  });
});
