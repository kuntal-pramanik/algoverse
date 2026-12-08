import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StepPlayer } from '../../shared/player/step-player';
import { VisualizerTemplate } from './visualizer-template';

@Component({
  imports: [VisualizerTemplate],
  template: `<visualizer-template topicId="bubble" [player]="player" [code]="['a', 'b']">
    <p class="canvas-content">canvas</p>
    <div controls>ops</div>
  </visualizer-template>`,
})
class Host {
  readonly player = new StepPlayer<number>();
  constructor() {
    this.player.load([
      { state: 1, note: 'first note', line: 0, vars: { i: 0 } },
      { state: 2, note: 'second note', line: 1, vars: { i: 1 } },
    ]);
  }
}

describe('VisualizerTemplate', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders topic header, projected content and narration', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Bubble Sort');
    expect(el.querySelector('.canvas-content')).toBeTruthy();
    expect(el.textContent).toContain('first note');
    expect(el.textContent).toContain('ops');
  });

  it('steps with the keyboard', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(fixture.componentInstance.player.index()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('second note');
  });
});
