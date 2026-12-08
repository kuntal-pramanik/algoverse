import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { CatalogService } from '../../core/services/catalog';
import { ProgressService } from '../../core/services/progress';
import { SnackbarService } from '../../core/services/snackbar';
import { TopicDto } from '../../data/models/topic';
import { FramePlayer } from '../../shared/player/step-player';
import { LegendItem } from '../../shared/visual/visual-state';
import { CodePanel } from '../../ui/code-panel/code-panel';
import { ComplexityBadges } from '../../ui/complexity-badges/complexity-badges';
import { Legend } from '../../ui/legend/legend';
import { LessonCard } from '../../ui/lesson-card/lesson-card';
import { PlayerControls } from '../../ui/player-controls/player-controls';
import { Tooltip } from '../../ui/tooltip/tooltip';
import { VarsPanel } from '../../ui/vars-panel/vars-panel';

/**
 * Page template for every visualizer:
 *  - header (title, summary, Big-O badges) resolved from the catalog by URL,
 *  - canvas card with narration banner + legend (default content),
 *  - transport bar, operations slot `[controls]`, toolbar slot `[toolbar]`,
 *  - side column with pseudocode, live variables and `[aside]` slot,
 *  - beginner lesson (open on first visit), previous / next topic links,
 *  - copy-link / copy-pseudocode actions and a toast when an animation finishes.
 * Keyboard: Space play/pause, ←/→ step, Home/End jump.
 */
@Component({
  selector: 'visualizer-template',
  imports: [
    RouterLink,
    CodePanel,
    VarsPanel,
    PlayerControls,
    ComplexityBadges,
    Legend,
    LessonCard,
    Tooltip,
  ],
  templateUrl: './visualizer-template.html',
  styleUrl: './visualizer-template.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--vz-dur]': 'player().transitionMs() + "ms"',
    '(document:keydown)': 'onKey($event)',
  },
})
export class VisualizerTemplate {
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);
  private readonly progress = inject(ProgressService);
  private readonly snackbar = inject(SnackbarService);
  private readonly doc = inject(DOCUMENT);

  readonly player = input.required<FramePlayer>();
  readonly code = input<readonly string[]>([]);
  readonly legend = input<readonly LegendItem[]>([]);
  /** Override the catalog topic (defaults to the topic matching the URL). */
  readonly topicId = input<string | undefined>(undefined);
  /** Optional title override (e.g. the chosen variant). */
  readonly heading = input<string | undefined>(undefined);
  readonly canvasMinHeight = input(340);
  /** Start playing once when the page first renders (if still on step 1). */
  readonly autoplay = input(true);

  private readonly noteEl = viewChild<ElementRef<HTMLElement>>('note');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly topic = computed<TopicDto | undefined>(() => {
    const id = this.topicId();
    return id ? this.catalog.byId(id) : this.catalog.byRoute(this.url());
  });
  protected readonly category = computed(() => {
    const t = this.topic();
    return t ? this.catalog.category(t.category) : undefined;
  });
  protected readonly lesson = computed(() => {
    const t = this.topic();
    return t ? this.catalog.lesson(t.id) : undefined;
  });
  protected readonly neighbours = computed(() => {
    const t = this.topic();
    return t ? this.catalog.neighbours(t.id) : {};
  });
  /** Lesson starts expanded the first time a topic is opened, collapsed afterwards. */
  protected readonly lessonOpen = linkedSignal({
    source: () => this.topic()?.id,
    computation: (id) => !id || !untracked(() => this.progress.isVisited(id)),
  });
  protected readonly frame = computed(() => this.player().current());
  protected readonly progressPct = computed(() => {
    const p = this.player();
    return p.total() > 1 ? (p.index() / (p.total() - 1)) * 100 : 0;
  });
  protected readonly stepLabel = computed(() => {
    const p = this.player();
    return p.total() ? `Step ${p.index() + 1} of ${p.total()}` : 'Ready';
  });

  constructor() {
    afterNextRender(() => {
      const p = this.player();
      if (this.autoplay() && !p.playing() && p.index() === 0 && p.total() > 1) p.toggle();
    });
    // re-trigger the narration fade whenever the note text changes
    effect(() => {
      const note = this.frame()?.note; // tracked: re-run when the narration changes
      const el = untracked(() => this.noteEl())?.nativeElement;
      if (note && el && typeof el.animate === 'function') {
        el.animate(
          [
            { opacity: 0, transform: 'translateY(4px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, easing: 'ease-out' },
        );
      }
    });
    // toast when a run plays through to the end (not when the user scrubs there)
    let wasPlaying = false;
    effect(() => {
      const p = this.player();
      const playing = p.playing();
      if (wasPlaying && !playing && p.total() > 1 && p.index() === p.total() - 1) {
        untracked(() =>
          this.snackbar.success(`Animation complete · ${p.total()} steps`, { duration: 2600 }),
        );
      }
      wasPlaying = playing;
    });
    effect(() => {
      const id = this.topic()?.id;
      if (id) untracked(() => this.progress.markVisited(id));
    });
  }

  protected copyLink(): void {
    this.copyText(this.doc.location?.href ?? '', 'Link to this visualizer copied');
  }

  protected copyCode(text: string): void {
    this.copyText(text, 'Pseudocode copied to clipboard');
  }

  private copyText(text: string, success: string): void {
    const clip = this.doc.defaultView?.navigator?.clipboard;
    if (!clip) {
      this.snackbar.error('Clipboard is not available in this browser');
      return;
    }
    clip.writeText(text).then(
      () => this.snackbar.success(success),
      () => this.snackbar.error('Could not copy – check the browser permission'),
    );
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName ?? '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || target?.isContentEditable) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const p = this.player();
    switch (event.key) {
      case ' ':
        if (tag === 'BUTTON') return;
        event.preventDefault();
        p.toggle();
        break;
      case 'ArrowRight':
        event.preventDefault();
        p.next();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        p.prev();
        break;
      case 'Home':
        p.first();
        break;
      case 'End':
        p.last();
        break;
    }
  }
}
