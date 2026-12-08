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
});
