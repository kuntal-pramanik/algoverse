import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { PATTERNS } from '../../../../data/mocks/patterns';
import { thumbKind } from '../../../../data/mocks/thumbs';
import { PatternDto } from '../../../../data/models/pattern';
import { TopicDto } from '../../../../data/models/topic';
import { TopicThumb } from '../../../../ui/topic-thumb/topic-thumb';
import { findPatterns } from '../../services/pattern-finder';

/** "Which technique fits my problem?" – describe it, or browse the patterns. */
@Component({
  selector: 'patterns-page',
  imports: [RouterLink, TopicThumb],
  templateUrl: './patterns.html',
  styleUrl: './patterns.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatternsPage {
  private readonly catalog = inject(CatalogService);
  protected readonly thumbKind = thumbKind;
  protected readonly text = signal('');
  protected readonly samples = [
    'Longest substring without repeating characters',
    'Cheapest route between two cities',
    'Merge overlapping meetings in a calendar',
    'The k-th largest number in a stream',
    'Number of ways to climb the stairs',
    'In which order can I take courses with prerequisites?',
  ];

  protected readonly hits = computed(() => findPatterns(this.text(), PATTERNS));
  /** Hits first, or every pattern while nothing was described. */
  protected readonly cards = computed(() =>
    this.text().trim()
      ? this.hits().map((h) => ({ pattern: h.pattern, because: h.because, best: h.strength === 1 }))
      : PATTERNS.map((pattern) => ({ pattern, because: [] as readonly string[], best: false })),
  );

  protected topics(p: PatternDto): TopicDto[] {
    return p.topics.map((id) => this.catalog.byId(id)).filter((t): t is TopicDto => !!t);
  }

  protected accent(t: TopicDto): string {
    return this.catalog.category(t.category)?.accent ?? '';
  }
}
