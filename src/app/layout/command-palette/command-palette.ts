import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { CatalogService } from '../../core/services/catalog';
import { TopicDto } from '../../data/models/topic';

/** Ctrl/⌘+K overlay to fuzzy-jump to any topic. */
@Component({
  selector: 'command-palette',
  templateUrl: './command-palette.html',
  styleUrl: './command-palette.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPalette {
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);
  readonly open = model(false);

  protected readonly query = signal('');
  protected readonly cursor = signal(0);
  protected readonly results = computed(() => this.catalog.search(this.query()).slice(0, 12));
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('search');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.query.set('');
        this.cursor.set(0);
        queueMicrotask(() => this.input()?.nativeElement.focus());
      }
    });
  }

  protected categoryTitle(t: TopicDto): string {
    return this.catalog.category(t.category)?.title ?? '';
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.cursor.set(0);
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.results().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.cursor.update((c) => (n ? (c + 1) % n : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.cursor.update((c) => (n ? (c - 1 + n) % n : 0));
    } else if (event.key === 'Enter') {
      const t = this.results()[this.cursor()];
      if (t) this.go(t);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected go(t: TopicDto): void {
    this.open.set(false);
    void this.router.navigateByUrl('/' + t.route);
  }
}
