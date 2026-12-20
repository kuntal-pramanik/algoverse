import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LayoutPrefs } from '../../core/services/layout-prefs';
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

  it('docks the playback bar only when there is a run to control', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const bar = (fixture.nativeElement as HTMLElement).querySelector('.transport')!;
    expect(bar.querySelector('player-controls')).toBeTruthy();
    expect(bar.classList).toContain('docked');
    fixture.componentInstance.player.load([{ state: 1, note: 'idle' }]);
    await fixture.whenStable();
    expect(bar.classList).not.toContain('docked');
  });

  it('steps with the keyboard', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(fixture.componentInstance.player.index()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('second note');
  });

  it('jumps to the next run of a clicked line and between timeline marks', async () => {
    const fixture = TestBed.createComponent(Host);
    const player = fixture.componentInstance.player;
    player.load([0, 0, 1, 0, 0, 1].map((line, i) => ({ state: i, note: `note ${i}`, line })));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const second = () => el.querySelectorAll<HTMLButtonElement>('button.jump')[1];
    second().click();
    expect(player.index()).toBe(2);
    second().click();
    expect(player.index()).toBe(5);
    second().click(); // starts over
    expect(player.index()).toBe(2);
    const press = (key: string) =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true }));
    player.first();
    press('ArrowRight'); // line 1 runs for the first time
    expect(player.index()).toBe(2);
    press('ArrowRight');
    expect(player.index()).toBe(2);
  });

  it('folds side panels and hides the side column', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[aria-label="Fold Pseudocode"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('code-panel')).toBeNull();
    el.querySelector<HTMLButtonElement>('[aria-label="Unfold Pseudocode"]')!.click();
    el.querySelector<HTMLButtonElement>('[aria-label="Hide the code and variables"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.columns')!.classList).toContain('solo');
    expect(TestBed.inject(LayoutPrefs).asideHidden()).toBe(true);
    localStorage.clear();
  });

  it('asks a question at a branch in predict mode and moves on after an answer', async () => {
    const fixture = TestBed.createComponent(Host);
    const player = fixture.componentInstance.player;
    player.load(
      Array.from({ length: 10 }, (_, i) => ({ state: i, note: `note ${i}`, line: i % 3 })),
    );
    TestBed.inject(LayoutPrefs).setPredictMode(true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('predict-card')).toBeNull();
    player.next(); // index 1 is the first checkpoint
    await fixture.whenStable();
    expect(el.querySelector('predict-card')).toBeTruthy();
    player.next(); // gated until answered
    expect(player.index()).toBe(1);
    const options = [...el.querySelectorAll<HTMLButtonElement>('predict-card .opt')];
    expect(options.map((o) => o.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('note 2')]),
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    await fixture.whenStable();
    expect(el.querySelector('predict-card .verdict')).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    expect(player.index()).toBe(2);
    expect(el.querySelector('predict-card')).toBeNull();
    TestBed.inject(LayoutPrefs).setPredictMode(false);
  });

  it('toggles predict mode from the header', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.predict-toggle',
    )!;
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(TestBed.inject(LayoutPrefs).predictMode()).toBe(true);
    toggle.click();
    expect(TestBed.inject(LayoutPrefs).predictMode()).toBe(false);
  });

  it('shows the call stack panel only for frames that carry calls', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('call-tree')).toBeNull();
    fixture.componentInstance.player.load([
      {
        state: 1,
        note: 'recursive',
        calls: {
          nodes: [{ id: 0, label: 'f(1)', short: '1', parent: null, depth: 0 }],
          size: 1,
          stack: [0],
        },
      },
    ]);
    await fixture.whenStable();
    expect(el.querySelector('call-tree')?.textContent).toContain('f(1)');
  });

  it('builds a share link with the page input and the current step', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tpl = fixture.debugElement.query(By.directive(VisualizerTemplate))
      .componentInstance as VisualizerTemplate;
    fixture.componentRef.instance.player.seek(1);
    expect(tpl.shareUrl()).toMatch(/\?step=2$/);
    fixture.componentInstance.player.seek(0);
    expect(tpl.shareUrl()).not.toContain('step=');
  });
});
