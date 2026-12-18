import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { CatalogService } from '../../core/services/catalog';
import { LayoutPrefs } from '../../core/services/layout-prefs';
import { LibraryService } from '../../core/services/library';
import { ProgressService } from '../../core/services/progress';
import { ThemeService } from '../../core/services/theme';
import { TopicDto } from '../../data/models/topic';
import { fuzzyWord, words } from '../../shared/text/fuzzy';

/** One row of the palette: a topic to open or an action to run. */
interface PaletteItem {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly tag: string;
  readonly action: boolean;
  run(): void;
}
interface PaletteGroup {
  readonly title: string;
  readonly items: readonly (PaletteItem & { readonly index: number })[];
}
interface Action {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly keywords: string;
  run(): void;
}

const MAX_TOPICS = 12;
const MAX_RECENT = 5;

/** Ctrl/⌘+K overlay: jump to any topic (typos are fine), reopen recent ones or run an action. */
@Component({
  selector: 'command-palette',
  templateUrl: './command-palette.html',
  styleUrl: './command-palette.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPalette {
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly prefs = inject(LayoutPrefs);
  private readonly progress = inject(ProgressService);
  private readonly library = inject(LibraryService);
  readonly open = model(false);
  readonly shortcuts = output<void>();

  protected readonly query = signal('');
  protected readonly cursor = signal(0);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('search');

  private readonly actions = computed<Action[]>(() => {
    const dark = this.theme.theme() === 'dark';
    const contrast = this.theme.highContrast();
    const safe = this.theme.colorSafe();
    const predict = this.prefs.predictMode();
    const rail = this.prefs.sidebarCollapsed();
    return [
      {
        id: 'theme',
        title: dark ? 'Use the light theme' : 'Use the dark theme',
        text: 'Switch between light and dark',
        keywords: 'toggle theme light dark mode appearance',
        run: () => this.theme.toggle(),
      },
      {
        id: 'contrast',
        title: contrast ? 'Turn high contrast off' : 'Turn high contrast on',
        text: 'Stronger text, borders and outlines',
        keywords: 'toggle high contrast accessibility a11y',
        run: () => this.theme.setHighContrast(!contrast),
      },
      {
        id: 'palette',
        title: safe ? 'Use the standard colours' : 'Use colour-blind safe colours',
        text: 'Avoids red / green pairs',
        keywords: 'toggle color colour blind safe palette accessibility a11y',
        run: () => this.theme.setColorSafe(!safe),
      },
      {
        id: 'predict',
        title: predict ? 'Turn predict mode off' : 'Turn predict mode on',
        text: 'Pause at key moments and guess what happens next',
        keywords: 'toggle predict quiz practice mode',
        run: () => this.prefs.setPredictMode(!predict),
      },
      {
        id: 'sidebar',
        title: rail ? 'Widen the sidebar' : 'Narrow the sidebar',
        text: 'Ctrl + B',
        keywords: 'toggle sidebar navigation collapse expand',
        run: () => this.prefs.toggleSidebar(),
      },
      {
        id: 'shortcuts',
        title: 'Show keyboard shortcuts',
        text: 'Press ? on any page',
        keywords: 'help keys keyboard shortcuts',
        run: () => this.shortcuts.emit(),
      },
      {
        id: 'patterns',
        title: 'Find the right technique',
        text: 'Describe a problem and get pointed to the matching topics',
        keywords: 'patterns guide which algorithm problem help technique',
        run: () => void this.router.navigateByUrl('/patterns'),
      },
      {
        id: 'home',
        title: 'Go to the overview',
        text: 'All topics and the Big-O cheat sheet',
        keywords: 'home overview start cheat sheet',
        run: () => void this.router.navigateByUrl('/'),
      },
    ];
  });

  protected readonly groups = computed<PaletteGroup[]>(() => {
    const q = this.query().trim();
    const groups: { title: string; items: PaletteItem[] }[] = [];
    if (q) {
      const typed = words(q);
      const hits = this.actions().filter((a) => {
        const keys = words(`${a.title} ${a.keywords}`);
        return typed.every((w) => keys.some((k) => fuzzyWord(w, k) < Infinity));
      });
      groups.push(
        { title: 'Topics', items: this.catalog.search(q).slice(0, MAX_TOPICS).map(this.topic) },
        { title: 'Actions', items: hits.map(this.action) },
      );
    } else {
      const here = untracked(() => this.catalog.byRoute(this.router.url)); // already open
      const recent = this.progress
        .recent()
        .map((id) => this.catalog.byId(id))
        .filter((t): t is TopicDto => !!t && t !== here)
        .slice(0, MAX_RECENT);
      const favourites = this.library
        .favourites()
        .map((id) => this.catalog.byId(id))
        .filter((t): t is TopicDto => !!t && !recent.includes(t));
      groups.push(
        { title: 'Recently opened', items: recent.map(this.topic) },
        { title: 'Favourites', items: favourites.map(this.topic) },
        { title: 'Actions', items: this.actions().map(this.action) },
        {
          title: 'Topics',
          items: this.catalog
            .path()
            .filter((t) => !recent.includes(t) && !favourites.includes(t))
            .slice(0, MAX_TOPICS)
            .map(this.topic),
        },
      );
    }
    let index = 0;
    return groups
      .filter((g) => g.items.length)
      .map((g) => ({ title: g.title, items: g.items.map((i) => ({ ...i, index: index++ })) }));
  });
  private readonly flat = computed(() => this.groups().flatMap((g) => g.items));

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.query.set('');
        this.cursor.set(0);
      });
      queueMicrotask(() => this.input()?.nativeElement.focus());
    });
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.cursor.set(0);
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.flat().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const by = event.key === 'ArrowDown' ? 1 : -1;
      this.cursor.update((c) => (n ? (c + by + n) % n : 0));
      const list = (event.target as HTMLElement).closest('[role=dialog]');
      queueMicrotask(() =>
        list?.querySelector(`#cp-${this.cursor()}`)?.scrollIntoView?.({ block: 'nearest' }),
      );
    } else if (event.key === 'Enter') {
      const item = this.flat()[this.cursor()];
      if (item) this.choose(item);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected choose(item: PaletteItem): void {
    this.open.set(false);
    item.run();
  }

  private readonly topic = (t: TopicDto): PaletteItem => ({
    id: 't-' + t.id,
    title: t.title,
    text: t.summary,
    tag: this.catalog.category(t.category)?.title ?? '',
    action: false,
    run: () => void this.router.navigateByUrl('/' + t.route),
  });

  private readonly action = (a: Action): PaletteItem => ({
    id: 'a-' + a.id,
    title: a.title,
    text: a.text,
    tag: '',
    action: true,
    run: a.run,
  });
}
