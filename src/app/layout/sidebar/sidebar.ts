import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { CatalogService } from '../../core/services/catalog';
import { LayoutPrefs } from '../../core/services/layout-prefs';
import { CategoryId } from '../../data/models/topic';
import { Logo } from '../../ui/logo/logo';
import { Tooltip } from '../../ui/tooltip/tooltip';

/**
 * Category navigation generated from the catalog.
 * - Full mode: collapsible groups (all collapsed except the active one) + quick filter.
 * - Rail mode (desktop, user toggle): category icons that open a flyout of topics.
 */
@Component({
  selector: 'sidebar',
  imports: [RouterLink, RouterLinkActive, Tooltip, Logo],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeFlyout()',
  },
})
export class Sidebar {
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly prefs = inject(LayoutPrefs);

  /** Mobile drawer open. */
  readonly open = input(false);
  readonly navigate = output<void>();

  protected readonly query = signal('');
  private readonly expanded = signal<ReadonlySet<CategoryId>>(new Set());
  protected readonly flyout = signal<CategoryId | null>(null);
  protected readonly flyoutTop = signal(0);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeCategory = computed(
    () => this.catalog.byRoute(this.url())?.category ?? null,
  );
  /** Rail only applies on desktop when the mobile drawer isn't open. */
  protected readonly rail = computed(() => this.prefs.sidebarCollapsed() && !this.open());

  /** Groups filtered by the query (matching groups are always expanded). */
  protected readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    const groups = this.catalog.groups();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        topics: g.category.title.toLowerCase().includes(q)
          ? g.topics
          : g.topics.filter(
              (t) => t.title.toLowerCase().includes(q) || t.tags.some((tag) => tag.includes(q)),
            ),
      }))
      .filter((g) => g.topics.length > 0);
  });

  protected readonly flyoutGroup = computed(() => {
    const id = this.flyout();
    return id ? this.catalog.groups().find((g) => g.category.id === id) : undefined;
  });

  constructor() {
    // keep the category of the current page expanded; close the flyout on navigation
    effect(() => {
      const active = this.activeCategory();
      untracked(() => {
        this.flyout.set(null);
        if (active && !this.expanded().has(active)) {
          this.expanded.update((s) => new Set([...s, active]));
        }
      });
    });
  }

  protected isCollapsed(id: CategoryId): boolean {
    return !this.query().trim() && !this.expanded().has(id);
  }

  protected toggle(id: CategoryId): void {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected openFlyout(id: CategoryId, event: MouseEvent): void {
    event.stopPropagation();
    if (this.flyout() === id) {
      this.flyout.set(null);
      return;
    }
    const btn = event.currentTarget as HTMLElement;
    const top = btn.getBoundingClientRect().top;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    // keep the flyout on screen (it is at most 70vh tall)
    this.flyoutTop.set(Math.max(8, Math.min(top - 8, vh - Math.min(vh * 0.7, 480) - 8)));
    this.flyout.set(id);
  }

  closeFlyout(): void {
    this.flyout.set(null);
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.flyout()) return;
    const target = event.target as Node | null;
    const fly = this.host.nativeElement.querySelector('.flyout');
    if (target && fly?.contains(target)) return;
    this.closeFlyout();
  }

  protected onNavigate(): void {
    this.closeFlyout();
    this.navigate.emit();
  }
}
