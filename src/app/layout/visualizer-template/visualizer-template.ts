import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { CatalogService } from '../../core/services/catalog';
import { EmbedService, withoutEmbed } from '../../core/services/embed';
import { ASIDE_WIDTH, LayoutPrefs } from '../../core/services/layout-prefs';
import {
  LibraryService,
  MAX_MARK_TEXT,
  MAX_NOTE,
  decodeMarks,
  encodeMarks,
  runKey,
} from '../../core/services/library';
import { PresentationService } from '../../core/services/presentation';
import { ProgressService } from '../../core/services/progress';
import { SnackbarService } from '../../core/services/snackbar';
import { SoundService } from '../../core/services/sound';
import { SpeechService } from '../../core/services/speech';
import { Frame } from '../../shared/player/frame';
import { nextRunOfLine, timelineMarkers } from '../../shared/player/markers';
import { TopicDto } from '../../data/models/topic';
import { buildQuestion, predictCheckpoints } from '../../shared/player/predict';
import { FramePlayer } from '../../shared/player/step-player';
import { LegendItem } from '../../shared/visual/visual-state';
import { CallTree } from '../../ui/call-tree/call-tree';
import { CodePanel, CodeTab } from '../../ui/code-panel/code-panel';
import { ComplexityBadges } from '../../ui/complexity-badges/complexity-badges';
import { FoldPanel } from '../../ui/fold-panel/fold-panel';
import { Legend } from '../../ui/legend/legend';
import { LessonCard } from '../../ui/lesson-card/lesson-card';
import { PredictCard } from '../../ui/predict-card/predict-card';
import { PlayerControls } from '../../ui/player-controls/player-controls';
import { SplitHandle } from '../../ui/split-handle/split-handle';
import { Tooltip } from '../../ui/tooltip/tooltip';
import { VarsPanel } from '../../ui/vars-panel/vars-panel';
import { ZoomStage } from '../../ui/zoom-stage/zoom-stage';
import { TopicMenu } from '../topic-menu/topic-menu';

/**
 * Page template for every visualizer:
 *  - header (title, summary, Big-O badges) resolved from the catalog by URL,
 *  - canvas card with narration banner + legend (default content),
 *  - transport bar, operations slot `[controls]`, toolbar slot `[toolbar]`,
 *  - side column with pseudocode, live variables and `[aside]` slot,
 *  - beginner lesson (open on first visit), previous / next topic links,
 *  - copy-link / copy-pseudocode actions and a toast when an animation finishes.
 *  - optional "Predict the next step" mode: at branch points playback pauses and a question
 *    card asks which narration comes next (gated through `FramePlayer.setGate`).
 *  - desktop: drag the divider to resize the side column, or hide it; each side panel folds.
 *  - optional narration: each step's note is read aloud, and playback waits for the sentence.
 *  - bookmarks: pinned steps of this run (with a note) as flags on the timeline; part of copied links.
 * Keyboard: Space play/pause, ←/→ step, Shift+←/→ previous / next timeline mark, Home/End jump,
 *  F presentation mode, N narration, B bookmark, + / − / 0 zoom; in a question 1-3 answer, Enter
 *  continues.
 */
/** Step number from `?step=` (2 or more), or 0. */
function sharedStepOf(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 1 ? n : 0;
}

/** Maps a frame to a tone frequency in Hz (or null for silence) for sound mode. */
export type ToneFn = (frame: Frame<unknown>) => number | null;

@Component({
  selector: 'visualizer-template',
  imports: [
    RouterLink,
    CallTree,
    CodePanel,
    VarsPanel,
    PlayerControls,
    ComplexityBadges,
    FoldPanel,
    Legend,
    LessonCard,
    PredictCard,
    SplitHandle,
    TopicMenu,
    Tooltip,
    ZoomStage,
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
  protected readonly prefs = inject(LayoutPrefs);
  protected readonly aside = ASIDE_WIDTH;
  private readonly sound = inject(SoundService);
  protected readonly speech = inject(SpeechService);
  private readonly library = inject(LibraryService);
  protected readonly presentation = inject(PresentationService);
  /** Shown under `/embed/…`: title, canvas and transport only. */
  protected readonly embedded = inject(EmbedService).on;
  /**
   * `?step=N` from a shared link: open the run paused on that step instead of auto-playing.
   * Kept until the run has that many frames (some pages produce frames asynchronously).
   */
  private readonly route = inject(ActivatedRoute);
  private pendingStep = sharedStepOf(this.route.snapshot.queryParamMap.get('step'));
  /** Bookmarks of a shared link, added to this browser's once the run has their steps. */
  private pendingMarks = decodeMarks(this.route.snapshot.queryParamMap.get('marks'));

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
  /** Offer "Predict the next step" mode (off for pages whose narration is not a single run). */
  readonly predictable = input(true);
  /** Gives the canvas the full width; the side panels move below it (for side-by-side views). */
  readonly wide = input(false);
  /**
   * Query parameters that recreate the page's current input (e.g. `{ values: '5,1,4' }`).
   * "Copy link" adds them, plus `step`, so a shared link opens exactly this run at this step.
   */
  readonly share = input<Readonly<Record<string, string | number | null | undefined>>>({});
  /** Maps a frame to a tone frequency (Hz) for sound mode; pages without it show no sound toggle. */
  readonly tone = input<ToneFn | undefined>(undefined);

  private readonly noteEl = viewChild<ElementRef<HTMLElement>>('note');
  private readonly stage = viewChild(ZoomStage);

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
  /** Real-code tabs for this topic (Python, JavaScript, Java, C++), when available. */
  protected readonly codeTabs = computed<CodeTab[]>(() => {
    const t = this.topic();
    return t
      ? this.catalog.code(t.id).map((s) => ({ id: s.lang, label: s.label, lines: s.lines }))
      : [];
  });
  protected readonly codeTab = this.prefs.codeTab;

  // favourites and notes (kept in this browser)
  protected readonly maxNote = MAX_NOTE;
  protected readonly favourite = computed(() => this.library.isFavourite(this.topic()?.id ?? ''));
  protected readonly myNote = computed(() => this.library.note(this.topic()?.id ?? ''));
  /** The notes panel starts open when there is something in it. */
  protected readonly noteOpen = linkedSignal({
    source: () => this.topic()?.id,
    computation: () => untracked(() => !!this.myNote()),
  });
  protected readonly link = () => this.shareUrl();
  /** The full page for this run, from an embedded one. */
  protected readonly openHref = computed(() => this.shareUrl());

  // bookmarks of this run (topic + input)
  protected readonly maxMark = MAX_MARK_TEXT;
  private readonly run = computed(() => {
    const t = this.topic();
    return t ? runKey(t.id, this.share()) : '';
  });
  protected readonly bookmarks = computed(() => {
    const total = this.player().total();
    return this.library.bookmarks(this.run()).filter((m) => m.step <= total);
  });
  protected readonly pins = computed(() =>
    this.bookmarks().map((m) => ({ index: m.step - 1, text: m.text })),
  );
  protected readonly markedHere = computed(() =>
    this.bookmarks().some((m) => m.step === this.player().index() + 1),
  );
  /** The bookmarks panel starts open when the run has some. */
  protected readonly marksOpen = linkedSignal({
    source: () => this.run(),
    computation: () => untracked(() => this.bookmarks().length > 0),
  });

  protected bookmarkStep(): void {
    const p = this.player();
    if (!this.topic() || p.total() < 2) return;
    const step = p.index() + 1;
    if (this.markedHere()) {
      this.snackbar.show(`Step ${step} is already bookmarked`, { duration: 1800 });
      return;
    }
    if (!this.library.setBookmark(this.run(), step, '')) {
      this.snackbar.error('This run has as many bookmarks as it can keep – remove one first');
      return;
    }
    this.marksOpen.set(true);
    this.snackbar.success(`Step ${step} bookmarked – add a note under Bookmarks`, {
      duration: 2400,
    });
  }

  protected editBookmark(step: number, event: Event): void {
    this.library.setBookmark(this.run(), step, (event.target as HTMLInputElement).value);
  }

  protected removeBookmark(step: number): void {
    this.library.removeBookmark(this.run(), step);
  }

  protected goToBookmark(step: number): void {
    const p = this.player();
    if (p.playing()) p.toggle();
    p.seek(step - 1);
  }

  protected toggleFavourite(): void {
    const t = this.topic();
    if (!t) return;
    const on = this.library.toggleFavourite(t.id);
    this.snackbar.show(on ? 'Added to your favourites' : 'Removed from your favourites', {
      duration: 1800,
    });
  }

  protected onNote(event: Event): void {
    const t = this.topic();
    if (t) this.library.setNote(t.id, (event.target as HTMLTextAreaElement).value);
  }

  /** Ticks on the timeline: swaps, calls, results and first-time lines. */
  protected readonly markers = computed(() => timelineMarkers(this.player().frames()));
  /** Pseudocode lines that run at least once, so clicking them leads somewhere. */
  protected readonly runnable = computed(() => {
    const frames = this.player().frames();
    if (frames.length < 2) return new Set<number>();
    return new Set(frames.map((f) => f.line ?? -1).filter((l) => l >= 0));
  });

  // predict the next step
  protected readonly predictOn = computed(() => this.predictable() && this.prefs.predictMode());
  private readonly answered = signal<ReadonlySet<number>>(new Set());
  protected readonly chosen = signal<number | undefined>(undefined);
  /** Playback was running when a question stopped it - resume after "Continue". */
  private resumeAfter = false;
  private readonly checkpoints = computed(
    () => new Set(predictCheckpoints(this.player().frames())),
  );
  protected readonly question = computed(() => {
    if (!this.predictOn()) return undefined;
    const p = this.player();
    const i = p.index();
    if (!this.checkpoints().has(i) || this.answered().has(i)) return undefined;
    return buildQuestion(p.frames(), i);
  });
  protected readonly progressPct = computed(() => {
    const p = this.player();
    return p.total() > 1 ? (p.index() / (p.total() - 1)) * 100 : 0;
  });
  protected readonly stepLabel = computed(() => {
    const p = this.player();
    return p.total() ? `Step ${p.index() + 1} of ${p.total()}` : 'Ready';
  });

  constructor() {
    // a new run (new input, algorithm...) starts with fresh questions
    effect(() => {
      this.player().frames();
      untracked(() => {
        this.answered.set(new Set());
        this.chosen.set(undefined);
      });
    });
    effect(() => {
      const p = this.player();
      if (!this.predictOn()) {
        p.setGate(null);
        return;
      }
      p.setGate((i) => {
        const block = this.checkpoints().has(i) && !this.answered().has(i);
        if (block && p.playing()) this.resumeAfter = true;
        return block;
      });
    });
    inject(DestroyRef).onDestroy(() => this.player().setGate(null));
    inject(DestroyRef).onDestroy(() => this.presentation.on() && this.presentation.stop());
    // a shared link: show exactly that step, paused, as soon as the run is long enough
    effect(() => {
      const p = this.player();
      const total = p.total();
      const step = this.pendingStep;
      if (!step || total < step) return;
      this.pendingStep = 0;
      untracked(() => {
        if (p.playing()) p.toggle();
        p.seek(step - 1);
      });
    });
    // bookmarks of a shared link: kept once the run is long enough to have their steps
    effect(() => {
      const total = this.player().total();
      const marks = this.pendingMarks;
      if (!marks.length || !this.run() || total < marks[marks.length - 1].step) return;
      this.pendingMarks = [];
      untracked(() => {
        this.library.importBookmarks(this.run(), marks);
        this.marksOpen.set(true);
      });
    });
    afterNextRender(() => {
      const p = this.player();
      if (this.pendingStep || p.index() > 0) return;
      if (this.autoplay() && !p.playing() && p.total() > 1) p.toggle();
    });
    // sound mode: one short tone per step that the page maps to a pitch
    effect(() => {
      const frame = this.frame();
      const toneOf = this.tone();
      if (!frame || !toneOf || !this.sound.enabled()) return;
      const hz = untracked(() => toneOf(frame));
      if (hz) untracked(() => this.sound.tone(hz, Math.min(140, this.player().transitionMs())));
    });
    // narration: read each new note aloud; playback holds the step until the sentence is done
    effect(() => {
      const note = this.frame()?.note;
      if (!note || !this.speech.enabled()) return;
      untracked(() => this.speech.say(note, this.player().speed()));
    });
    effect(() => this.player().setHold(this.speech.enabled() && this.speech.speaking()));
    inject(DestroyRef).onDestroy(() => {
      this.speech.stop();
      this.player().setHold(false);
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

  protected togglePredict(): void {
    const on = !this.prefs.predictMode();
    this.prefs.setPredictMode(on);
    this.snackbar.show(
      on
        ? 'Predict mode on: the animation will stop at key moments and ask what happens next'
        : 'Predict mode off',
      { duration: 3200 },
    );
  }

  protected choose(option: number): void {
    if (this.chosen() === undefined) this.chosen.set(option);
  }

  /** Marks the question answered and moves on (resuming playback if it was running). */
  protected proceed(): void {
    const q = this.question();
    if (!q) return;
    this.answered.update((s) => new Set(s).add(q.at));
    this.chosen.set(undefined);
    const p = this.player();
    p.next();
    if (this.resumeAfter) {
      this.resumeAfter = false;
      p.toggle();
    }
  }

  protected readonly soundOn = computed(() => !!this.tone() && this.sound.enabled());

  protected toggleSound(): void {
    const on = !this.sound.enabled();
    if (on && !this.sound.supported) {
      this.snackbar.error('Sound is not available in this browser');
      return;
    }
    this.sound.setEnabled(on);
    this.snackbar.show(on ? 'Sound on: a tone for every comparison and swap' : 'Sound off', {
      duration: 2600,
    });
  }

  protected toggleNarration(): void {
    const on = !this.speech.enabled();
    if (on && !this.speech.supported) {
      this.snackbar.error('Reading aloud is not available in this browser');
      return;
    }
    this.speech.setEnabled(on);
    this.snackbar.show(
      on ? 'Narration on: every step is read aloud, and playback waits for it' : 'Narration off',
      { duration: 2600 },
    );
  }

  /** Address of this page with the current input and step, for sharing. */
  shareUrl(): string {
    const loc = this.doc.location;
    if (!loc) return '';
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(this.share())) {
      if (v !== null && v !== undefined && v !== '') params.set(k, String(v));
    }
    const step = this.player().index() + 1;
    if (step > 1) params.set('step', String(step));
    if (this.bookmarks().length) params.set('marks', encodeMarks(this.bookmarks()));
    const query = params.toString();
    return `${loc.origin}${withoutEmbed(loc.pathname)}${query ? '?' + query : ''}`;
  }

  protected copyLink(): void {
    const step = this.player().index() + 1;
    this.copyText(
      this.shareUrl(),
      step > 1
        ? `Link to step ${step} copied – it opens this exact run`
        : 'Link to this run copied',
    );
  }

  protected copyCode(text: string): void {
    this.copyText(text, 'Code copied to clipboard');
  }

  /** Jumps to the next step that runs a pseudocode line. */
  protected jumpToLine(line: number): void {
    const p = this.player();
    const to = nextRunOfLine(p.frames(), line, p.index());
    if (to < 0) return;
    if (p.playing()) p.toggle();
    if (to <= p.index())
      this.snackbar.show('That was the last time – starting over from the first one', {
        duration: 2200,
      });
    p.seek(to);
  }

  /** Jumps to the next (1) or previous (-1) mark on the timeline. */
  /** Vim-style keys typed so far: a count (`12`), `g` waiting for a second `g`, `'` for a digit. */
  protected readonly pendingKeys = signal('');

  /** Jumps to the previous / next bookmark of this run. */
  private jumpToBookmark(direction: 1 | -1): void {
    const p = this.player();
    const steps = this.bookmarks()
      .map((m) => m.step - 1)
      .sort((a, b) => a - b);
    const to =
      direction > 0 ? steps.find((i) => i > p.index()) : steps.filter((i) => i < p.index()).at(-1);
    if (to !== undefined) this.seekTo(to);
  }

  /** Jumps to the n-th bookmark (1-based, in step order). */
  private jumpToNthBookmark(n: number): void {
    const steps = this.bookmarks()
      .map((m) => m.step - 1)
      .sort((a, b) => a - b);
    if (n >= 1 && n <= steps.length) this.seekTo(steps[n - 1]);
  }

  private seekTo(index: number): void {
    const p = this.player();
    if (p.playing()) p.toggle();
    p.seek(Math.max(0, Math.min(p.total() - 1, index)));
  }

  /**
   * Vim-style keys for keyboard-first presenting: `h` / `k` back and `l` / `j` forward (with a
   * count: `5l`), `gg` / `^` first step, `G` / `$` last step (`12G` step 12), `[` / `]` previous /
   * next timeline mark, `{` / `}` previous / next bookmark, `'3` third bookmark. Returns true when
   * the key was one of them.
   */
  private vimKey(key: string): boolean {
    const pending = this.pendingKeys();
    const count = /^\d+$/.test(pending) ? Number(pending) : undefined;
    const p = this.player();
    if (pending === "'") {
      this.pendingKeys.set('');
      if (/^[1-9]$/.test(key)) this.jumpToNthBookmark(Number(key));
      return true;
    }
    if (pending.endsWith('g')) {
      this.pendingKeys.set('');
      if (key !== 'g') return false;
      const n = Number(pending.slice(0, -1));
      this.seekTo(n ? n - 1 : 0);
      return true;
    }
    // a count starts with 1-9 (0 alone is "zoom to 100 %") and goes on with any digit
    if (/^[1-9]$/.test(key) || (count !== undefined && key === '0')) {
      this.pendingKeys.set(pending + key);
      return true;
    }
    const n = count ?? 1;
    this.pendingKeys.set('');
    switch (key) {
      case 'l':
      case 'j':
        if (p.playing()) p.toggle();
        for (let i = 0; i < n && p.index() < p.total() - 1; i++) p.next();
        return true;
      case 'h':
      case 'k':
        if (p.playing()) p.toggle();
        for (let i = 0; i < n && p.index() > 0; i++) p.prev();
        return true;
      case 'g':
        this.pendingKeys.set((count ?? '') + 'g');
        return true;
      case 'G':
        this.seekTo(count ? count - 1 : p.total() - 1);
        return true;
      case '^':
        this.seekTo(0);
        return true;
      case '$':
        this.seekTo(p.total() - 1);
        return true;
      case ']':
      case '[':
        for (let i = 0; i < n; i++) this.jumpToMark(key === ']' ? 1 : -1);
        return true;
      case '}':
      case '{':
        for (let i = 0; i < n; i++) this.jumpToBookmark(key === '}' ? 1 : -1);
        return true;
      case "'":
      case '`':
        this.pendingKeys.set("'");
        return true;
    }
    // any other key ends a count or a half-typed command and does its usual job
    return false;
  }

  private jumpToMark(direction: 1 | -1): void {
    const p = this.player();
    const marks = this.markers().map((m) => m.index);
    const to =
      direction > 0 ? marks.find((i) => i > p.index()) : marks.filter((i) => i < p.index()).at(-1);
    if (to === undefined) return;
    if (p.playing()) p.toggle();
    p.seek(to);
  }

  protected setCodeTab(tab: string): void {
    this.prefs.setCodeTab(tab);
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
    const q = this.question();
    if (q) {
      const n = Number(event.key);
      if (Number.isInteger(n) && n >= 1 && n <= q.options.length) {
        event.preventDefault();
        this.choose(n - 1);
        return;
      }
      if (event.key === 'Enter' && this.chosen() !== undefined) {
        event.preventDefault();
        this.proceed();
        return;
      }
    }
    if (this.vimKey(event.key)) {
      event.preventDefault();
      return;
    }
    const p = this.player();
    switch (event.key) {
      case ' ':
        if (tag === 'BUTTON') return;
        event.preventDefault();
        p.toggle();
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (event.shiftKey) this.jumpToMark(1);
        else p.next();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (event.shiftKey) this.jumpToMark(-1);
        else p.prev();
        break;
      case 'f':
      case 'F':
        event.preventDefault();
        this.presentation.toggle();
        break;
      case '+':
      case '=':
        event.preventDefault();
        this.stage()?.zoomIn();
        break;
      case '-':
        event.preventDefault();
        this.stage()?.zoomOut();
        break;
      case '0':
        event.preventDefault();
        this.stage()?.fit();
        break;
      case 'b':
      case 'B':
        event.preventDefault();
        this.bookmarkStep();
        break;
      case 'n':
      case 'N':
        event.preventDefault();
        this.toggleNarration();
        break;
      case 'Escape':
        if (this.presentation.on()) this.presentation.stop();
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
