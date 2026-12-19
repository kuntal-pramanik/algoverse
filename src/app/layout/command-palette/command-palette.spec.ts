import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ProgressService } from '../../core/services/progress';
import { ThemeService } from '../../core/services/theme';
import { CommandPalette } from './command-palette';

describe('CommandPalette', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  async function render() {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CommandPalette);
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const type = async (text: string) => {
      const input = el.querySelector('input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const press = async (key: string) => {
      el.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await fixture.whenStable();
    };
    const titles = () => [...el.querySelectorAll('.item .font-medium')].map((x) => x.textContent);
    return { fixture, el, nav, type, press, titles };
  }

  it('filters and navigates with the keyboard', async () => {
    const { fixture, nav, type, press } = await render();
    await type('dijk');
    await press('Enter');
    expect(nav).toHaveBeenCalledWith('/graphs/dijkstra');
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('forgives typos and says so when nothing matches', async () => {
    const { el, type, titles } = await render();
    await type('djikstra');
    expect(titles()[0]).toContain('Dijkstra');
    await type('zzzzzz');
    expect(el.textContent).toContain('Nothing matches');
  });

  it('runs actions such as switching the theme', async () => {
    const theme = TestBed.inject(ThemeService);
    const { type, press, titles, nav } = await render();
    await type('toggle theme');
    expect(titles()).toEqual(['Use the light theme']);
    await press('Enter');
    expect(theme.theme()).toBe('light');
    expect(nav).not.toHaveBeenCalled();
    theme.toggle();
  });

  it('starts with the recently opened topics, newest first', async () => {
    const progress = TestBed.inject(ProgressService);
    for (const id of ['bubble', 'stack', 'bubble', 'bfs']) progress.markVisited(id);
    const { el, titles, press, nav } = await render();
    expect(el.querySelector('.panel-title')?.textContent).toBe('Recently opened');
    expect(titles().slice(0, 3)).toEqual(['Breadth-First Search', 'Bubble Sort', 'Stack']);
    await press('ArrowDown');
    await press('Enter');
    expect(nav).toHaveBeenCalledWith('/sorting/bubble');
  });
});
