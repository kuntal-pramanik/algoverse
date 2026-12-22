import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { LibraryService } from '../../../../core/services/library';
import { thumbKind } from '../../../../data/mocks/thumbs';
import { CategoryId, TopicDto } from '../../../../data/models/topic';
import { ComplexityBadges } from '../../../../ui/complexity-badges/complexity-badges';
import { Select, SelectOption } from '../../../../ui/select/select';
import { TopicThumb } from '../../../../ui/topic-thumb/topic-thumb';

type CategoryFilter = CategoryId | 'all';

/** Landing page: hero, feature overview, searchable topic explorer and Big-O cheat sheet. */
@Component({
  selector: 'home-page',
  imports: [RouterLink, ComplexityBadges, Select, TopicThumb],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  protected readonly catalog = inject(CatalogService);
  protected readonly thumbKind = thumbKind;
  private readonly library = inject(LibraryService);
  /** The learner's own favourites (empty in the prerendered page). */
  protected readonly favourites = computed(() =>
    this.library
      .favourites()
      .map((id) => this.catalog.byId(id))
      .filter((t): t is TopicDto => !!t)
      .map((t) => ({ t, accent: this.catalog.category(t.category)?.accent ?? '' })),
  );
  private readonly doc = inject(DOCUMENT);

  protected readonly stats = computed(() => [
    { label: 'Visualizations', value: this.catalog.topics().length },
    { label: 'Categories', value: this.catalog.categories().length },
    { label: 'Setup required', value: 'None' },
  ]);
  /** Decorative hero bars (deterministic for SSR). */
  protected readonly heroBars = [38, 72, 24, 90, 56, 18, 80, 44, 64, 30, 96, 50];

  protected readonly features = [
    {
      icon: 'learn',
      title: 'Concept first',
      text: 'Each topic opens with a plain-English lesson, an analogy and a tiny worked example.',
    },
    {
      icon: 'play',
      title: 'Every step explained',
      text: 'Play, pause or step through frames – each one says what happens and why, with live calculations.',
    },
    {
      icon: 'edit',
      title: 'Your own input',
      text: 'Type your own numbers, words, graphs or items and watch the algorithm react.',
    },
  ];

  // ── topic explorer ──────────────────────────────────────────────
  protected readonly query = signal('');
  protected readonly filter = signal<CategoryFilter>('all');

  protected readonly explorer = computed(() => {
    const hits = this.query().trim() ? new Set(this.catalog.search(this.query())) : null;
    const f = this.filter();
    return this.catalog
      .groups()
      .filter((g) => f === 'all' || g.category.id === f)
      .map((g) => ({
        ...g,
        topics: hits ? g.topics.filter((t) => hits.has(t)) : g.topics,
      }))
      .filter((g) => g.topics.length > 0);
  });
  protected readonly resultCount = computed(() =>
    this.explorer().reduce((n, g) => n + g.topics.length, 0),
  );

  // ── cheat sheet ─────────────────────────────────────────────────
  protected readonly sheetCategory = signal<CategoryId>('sorting');
  protected readonly cheatSheet = computed(() =>
    this.catalog.topics().filter((t) => t.category === this.sheetCategory()),
  );

  protected readonly sheetOptions = computed<SelectOption<CategoryId>[]>(() =>
    this.catalog.categories().map((c) => ({
      value: c.id,
      label: c.title,
      hint: String(this.catalog.groups().find((g) => g.category.id === c.id)?.topics.length ?? ''),
    })),
  );

  /** Smooth-scrolls to the topic explorer and puts the cursor in its search box. */
  protected exploreTopics(): void {
    const section = this.doc.getElementById('topics');
    if (!section) return;
    section.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    section.querySelector<HTMLInputElement>('input[type="search"]')?.focus({ preventScroll: true });
  }

  protected setSheet(id: CategoryId | undefined): void {
    if (id) this.sheetCategory.set(id);
  }
}
