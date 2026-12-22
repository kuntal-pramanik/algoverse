import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ExportService } from '../../core/services/exporter';
import { LibraryService } from '../../core/services/library';
import { TOPICS } from '../../data/mocks/catalog';
import { StepPlayer } from '../../shared/player/step-player';
import { TopicMenu } from './topic-menu';

describe('TopicMenu', () => {
  beforeEach(() => localStorage.clear());

  async function render() {
    const exporter = {
      png: vi.fn(() => Promise.resolve()),
      svg: vi.fn(() => Promise.resolve()),
      gif: vi.fn(() => Promise.resolve(true)),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ExportService, useValue: exporter }],
    });
    const player = new StepPlayer<number>();
    player.load([0, 1, 2].map((state) => ({ state, note: '' })));
    const fixture = TestBed.createComponent(TopicMenu);
    const topic = TOPICS.find((t) => t.id === 'bubble')!;
    const target = document.createElement('div');
    fixture.componentRef.setInput('topic', topic);
    fixture.componentRef.setInput('player', player);
    fixture.componentRef.setInput('target', target);
    fixture.componentRef.setInput('link', () => 'http://x/sorting/bubble?values=3,1&step=2');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const press = async (text: string) => {
      const b = [...el.querySelectorAll('button')].find((x) =>
        (x.getAttribute('aria-label') ?? x.textContent)!.includes(text),
      )!;
      b.click();
      await fixture.whenStable();
    };
    await press('More');
    return { el, press, exporter, player, target, fixture };
  }

  it('saves, opens and deletes inputs', async () => {
    const { el, press, fixture } = await render();
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const name = el.querySelector('input')!;
    name.value = 'Tricky';
    name.dispatchEvent(new Event('input'));
    await press('Save');
    expect(TestBed.inject(LibraryService).saves()[0]).toMatchObject({
      name: 'Tricky',
      query: 'values=3,1&step=2',
    });
    await press('Tricky');
    expect(nav).toHaveBeenLastCalledWith('/sorting/bubble?values=3,1&step=2');
    await press('More');
    document.body.append(el);
    await press('Delete Tricky');
    expect(el.querySelector('.menu')).not.toBeNull(); // the clicked row is gone, the menu stays
    document.body.click();
    await fixture.whenStable();
    expect(el.querySelector('.menu')).toBeNull();
    el.remove();
    expect(TestBed.inject(LibraryService).saves()).toEqual([]);
  });

  it('downloads the step and the run', async () => {
    const { press, exporter, player, target } = await render();
    player.seek(1);
    await press('This step as picture');
    expect(exporter.png).toHaveBeenCalledWith(target, 'bubble-step-2');
    await press('More');
    await press('The whole run');
    expect(exporter.gif).toHaveBeenCalledWith(
      target,
      player,
      'bubble',
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('copies an iframe that embeds this run', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { press } = await render();
    await press('Copy embed code');
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('src="http://x/embed/sorting/bubble?values=3,1&amp;step=2"'),
    );
  });
});
