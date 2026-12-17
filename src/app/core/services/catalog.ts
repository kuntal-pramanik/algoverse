import { Injectable, computed, signal } from '@angular/core';
import { CATEGORIES, TOPICS } from '../../data/mocks/catalog';
import { CODE_SAMPLES } from '../../data/mocks/code-samples';
import { COUNTEREXAMPLES } from '../../data/mocks/counterexamples';
import { CounterexampleDto } from '../../data/models/counterexample';
import { LESSONS } from '../../data/mocks/lessons';
import { CodeSampleDto } from '../../data/models/code-sample';
import { LessonDto } from '../../data/models/lesson';
import { CategoryDto, CategoryId, TopicDto } from '../../data/models/topic';

export interface CategoryGroup {
  readonly category: CategoryDto;
  readonly topics: readonly TopicDto[];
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
    const clean = route.replace(/^\/+/, '').split(/[?#]/)[0];
    return this._topics().find((t) => t.route === clean);
  }

  byId(id: string): TopicDto | undefined {
    return this._topics().find((t) => t.id === id);
  }

  search(query: string): TopicDto[] {
    const q = query.trim().toLowerCase();
    if (!q) return [...this._topics()];
    const score = (t: TopicDto): number => {
      const title = t.title.toLowerCase();
      if (title.startsWith(q)) return 3;
      if (title.includes(q)) return 2;
      if (t.tags.some((tag) => tag.includes(q)) || t.category.includes(q)) return 1;
      if (t.summary.toLowerCase().includes(q)) return 0.5;
      return 0;
    };
    return this._topics()
      .map((t) => ({ t, s: score(t) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.t);
  }
}
