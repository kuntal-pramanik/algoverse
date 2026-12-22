import { Injectable, computed, signal } from '@angular/core';
import { CATEGORIES, DOMAINS, TOPICS } from '../../data/mocks/catalog';
import { CODE_SAMPLES } from '../../data/mocks/code-samples';
import { COUNTEREXAMPLES } from '../../data/mocks/counterexamples';
import { CounterexampleDto } from '../../data/models/counterexample';
import { LESSONS } from '../../data/mocks/lessons';
import { CodeSampleDto } from '../../data/models/code-sample';
import { LessonDto } from '../../data/models/lesson';
import { CategoryDto, CategoryId, DomainDto, TopicDto } from '../../data/models/topic';
import { fuzzyWord, words } from '../../shared/text/fuzzy';
import { withoutEmbed } from './embed';

export interface CategoryGroup {
  readonly category: CategoryDto;
  readonly topics: readonly TopicDto[];
}

export interface DomainGroup {
  readonly domain: DomainDto;
  readonly groups: readonly CategoryGroup[];
}

/** Application-wide read model of every topic (the mock "API" for navigation). */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly _categories = signal<readonly CategoryDto[]>(CATEGORIES);
  private readonly _topics = signal<readonly TopicDto[]>(TOPICS);

  readonly categories = this._categories.asReadonly();
  readonly topics = this._topics.asReadonly();
  readonly groups = computed<CategoryGroup[]>(() =>
    this._categories().map((category) => ({
      category,
      topics: this._topics().filter((t) => t.category === category.id),
    })),
  );

  /** Category groups under their domain (sidebar sections), domains without categories left out. */
  readonly domains = computed<DomainGroup[]>(() =>
    DOMAINS.map((domain) => ({
      domain,
      groups: this.groups().filter((g) => g.category.domain === domain.id),
    })).filter((d) => d.groups.length > 0),
  );

  /** Every topic in recommended learning order (category order, then catalog order). */
  readonly path = computed<TopicDto[]>(() => this.groups().flatMap((g) => [...g.topics]));

  /** "Watch it fail" input for a topic, if it has one. */
  counterexample(topicId: string): CounterexampleDto | undefined {
    return COUNTEREXAMPLES[topicId];
  }

  /** Real-code implementations (Python, JavaScript, Java, C++) of a topic, if any. */
  code(topicId: string): readonly CodeSampleDto[] {
    return CODE_SAMPLES[topicId] ?? [];
  }

  lesson(topicId: string): LessonDto | undefined {
    return LESSONS[topicId];
  }

  /** Previous / next topic along the learning path. */
  neighbours(topicId: string): { prev?: TopicDto; next?: TopicDto } {
    const path = this.path();
    const i = path.findIndex((t) => t.id === topicId);
    if (i < 0) return {};
    return { prev: path[i - 1], next: path[i + 1] };
  }

  category(id: CategoryId): CategoryDto | undefined {
    return this._categories().find((c) => c.id === id);
  }

  byRoute(route: string): TopicDto | undefined {
    const clean = withoutEmbed('/' + route.replace(/^\/+/, ''))
      .replace(/^\/+/, '')
      .split(/[?#]/)[0];
    return this._topics().find((t) => t.route === clean);
  }

  byId(id: string): TopicDto | undefined {
    return this._topics().find((t) => t.id === id);
  }

  /**
   * Topics matching every typed word, best first. Titles count most, then tags and category, then
   * the summary. Only when nothing matches exactly are typing slips forgiven ("djikstra").
   */
  search(query: string): TopicDto[] {
    const typed = words(query);
    if (!typed.length) return [...this._topics()];
    const whole = query.trim().toLowerCase();
    const exact = this.rank((t) => {
      const title = t.title.toLowerCase();
      if (title.startsWith(whole)) return 5;
      if (title.includes(whole)) return 4;
      const about = `${t.tags.join(' ')} ${this.category(t.category)?.title ?? ''}`.toLowerCase();
      const all = typed.map((w) =>
        title.includes(w) ? 3 : about.includes(w) ? 2 : t.summary.toLowerCase().includes(w) ? 1 : 0,
      );
      return all.includes(0) ? 0 : all.reduce<number>((a, b) => a + b, 0) / all.length;
    });
    if (exact.length) return exact;
    return this.rank((t) => {
      const inTitle = words(t.title);
      const inTags = words(t.tags.join(' '));
      let score = 1;
      for (const w of typed) {
        const title = Math.min(...inTitle.map((x) => fuzzyWord(w, x)));
        const tag = Math.min(...inTags.map((x) => fuzzyWord(w, x)), Infinity) + 0.5;
        score += 3 - Math.min(title, tag);
      }
      return Math.max(0, score);
    });
  }

  private rank(score: (t: TopicDto) => number): TopicDto[] {
    return this._topics()
      .map((t) => ({ t, s: score(t) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.t);
  }
}
