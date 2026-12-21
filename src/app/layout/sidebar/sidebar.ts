import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { CatalogService, DomainGroup } from '../../core/services/catalog';
import { LayoutPrefs } from '../../core/services/layout-prefs';
import { CategoryId, DomainId } from '../../data/models/topic';
import { Logo } from '../../ui/logo/logo';
import { Tooltip } from '../../ui/tooltip/tooltip';

/**
 * Category navigation generated from the catalog.
 * - Full mode: collapsible domains → collapsible categories (all collapsed except the active
 *   ones) + quick filter, sticky headers, scroll-edge cues and a "collapse all" control.
 * - Rail mode (desktop, user toggle): category icons, split by domain, that open a flyout of topics.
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
  private readonly injector = inject(Injector);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  protected readonly prefs = inject(LayoutPrefs);

  /** Mobile drawer open. */
  readonly open = input(false);
  readonly navigate = output<void>();

  protected readonly query = signal('');
  private readonly expanded = signal<ReadonlySet<CategoryId>>(new Set());
  private readonly openDomains = signal<ReadonlySet<DomainId>>(new Set());
  /** The topic list has content hidden above / below the visible part. */
  protected readonly moreAbove = signal(false);
  protected readonly moreBelow = signal(false);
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

  /** Filtered groups under their domain (domains without a match left out). */
  protected readonly sections = computed<DomainGroup[]>(() => {
    const groups = this.groups();
    return this.catalog
      .domains()
      .map((d) => ({
        domain: d.domain,
        groups: groups.filter((g) => g.category.domain === d.domain.id),
      }))
      .filter((d) => d.groups.length > 0);
  });

  /** Rail: every category, split by domain (the rail has no filter). */
  protected readonly railDomains = this.catalog.domains;

  protected readonly activeDomain = computed(() => {
    const id = this.activeCategory();
    return id ? (this.catalog.category(id)?.domain ?? null) : null;
  });

  /** Something can be collapsed (hidden while filtering, where everything is expanded). */
  protected readonly anyExpanded = computed(
    () => !this.query().trim() && (this.expanded().size > 0 || this.openDomains().size > 0),
  );

  protected readonly flyoutGroup = computed(() => {
    const id = this.flyout();
    return id ? this.catalog.groups().find((g) => g.category.id === id) : undefined;
  });

  constructor() {
    // keep the category (and domain) of the current page expanded, bring its link into view and
    // close the flyout on navigation
    effect(() => {
      const active = this.activeCategory();
      const domain = this.activeDomain();
      this.url();
      untracked(() => {
        this.flyout.set(null);
        if (active && !this.expanded().has(active)) {
          this.expanded.update((s) => new Set([...s, active]));
        }
        if (domain && !this.openDomains().has(domain)) {
          this.openDomains.update((s) => new Set([...s, domain]));
        }
        afterNextRender(() => this.revealActive(), { injector: this.injector });
      });
    });

    // scroll-edge cues: re-measure when the list scrolls (template) or changes size
    effect((onCleanup) => {
      const el = this.scroller()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => this.measureEdges());
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
      onCleanup(() => ro.disconnect());
    });
  }

  protected isDomainCollapsed(id: DomainId): boolean {
    return !this.query().trim() && !this.openDomains().has(id);
  }

  protected toggleDomain(id: DomainId): void {
    this.openDomains.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected collapseAll(): void {
    this.expanded.set(new Set());
    this.openDomains.set(new Set());
    const el = this.scroller()?.nativeElement;
    if (el) el.scrollTop = 0;
  }

  protected measureEdges(): void {
    const el = this.scroller()?.nativeElement;
    if (!el) return;
    this.moreAbove.set(el.scrollTop > 1);
    this.moreBelow.set(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  }

  /** Scroll the list (never the page) so the current topic sits clear of the sticky headers. */
  private revealActive(): void {
    const el = this.scroller()?.nativeElement;
    const link = el?.querySelector<HTMLElement>('a.sub.active');
    if (!el || !link) return;
    const box = el.getBoundingClientRect();
    const r = link.getBoundingClientRect();
    const clearTop = 72; // domain + category header
    if (r.top < box.top + clearTop || r.bottom > box.bottom) {
      el.scrollTop += r.top - box.top - box.height / 3;
    }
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
