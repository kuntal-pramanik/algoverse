import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { embedCode } from '../../core/services/embed';
import { ExportService } from '../../core/services/exporter';
import { LibraryService, SavedInput } from '../../core/services/library';
import { PresentationService } from '../../core/services/presentation';
import { SnackbarService } from '../../core/services/snackbar';
import { TopicDto } from '../../data/models/topic';
import { FramePlayer } from '../../shared/player/step-player';
import { Tooltip } from '../../ui/tooltip/tooltip';

/** "More" menu of a visualizer: saved inputs, downloads and presentation mode. */
@Component({
  selector: 'topic-menu',
  imports: [Tooltip],
  templateUrl: './topic-menu.html',
  styleUrl: './topic-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onOutside($event)',
    '(keydown.escape)': 'open.set(false)',
    '(keydown)': '$event.stopPropagation()',
  },
})
export class TopicMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly library = inject(LibraryService);
  private readonly exporter = inject(ExportService);
  private readonly snackbar = inject(SnackbarService);
  private readonly router = inject(Router);
  protected readonly presentation = inject(PresentationService);

  readonly topic = input.required<TopicDto>();
  readonly player = input.required<FramePlayer>();
  /** The part to save as a picture. */
  readonly target = input.required<HTMLElement>();
  /** Address of the current input (and step). */
  readonly link = input.required<() => string>();

  protected readonly open = signal(false);
  protected readonly name = signal('');
  protected readonly saves = computed(() => this.library.savesOf(this.topic().id));
  /** Progress of the GIF being recorded, e.g. "12 / 80". */
  protected readonly recording = signal('');
  private cancelled = false;

  protected onOutside(event: Event): void {
    // the path, not the target: a clicked item may already have been replaced
    if (!event.composedPath().includes(this.host.nativeElement)) this.open.set(false);
  }

  protected save(): void {
    const query = new URL(this.link()()).search.slice(1);
    this.library.save(this.topic().id, this.name(), query);
    this.name.set('');
    this.snackbar.success('Input saved in this browser');
  }

  /** Opens the page anew, because inputs are only read when a page starts. */
  protected async load(s: SavedInput): Promise<void> {
    this.open.set(false);
    await this.router.navigateByUrl('/patterns', { skipLocationChange: true });
    await this.router.navigateByUrl(`/${this.topic().route}${s.query ? '?' + s.query : ''}`);
  }

  protected remove(s: SavedInput): void {
    this.library.removeSave(s.id);
  }

  protected present(): void {
    this.open.set(false);
    this.presentation.start();
  }

  /** Copies an iframe that shows this run (input, step and bookmarks) on another page. */
  protected copyEmbed(): void {
    this.open.set(false);
    const clip = globalThis.navigator?.clipboard;
    if (!clip) {
      this.snackbar.error('Clipboard is not available in this browser');
      return;
    }
    clip.writeText(embedCode(this.link()(), this.topic().title)).then(
      () => this.snackbar.success('Embed code copied – paste it into a slide, course page or blog'),
      () => this.snackbar.error('Could not copy – check the browser permission'),
    );
  }

  protected async download(kind: 'png' | 'svg' | 'gif'): Promise<void> {
    if (this.recording()) return;
    const p = this.player();
    if (p.playing()) p.toggle();
    const file = `${this.topic().id}${kind === 'gif' ? '' : `-step-${p.index() + 1}`}`;
    try {
      if (kind !== 'gif') {
        this.open.set(false);
        await this.exporter[kind](this.target(), file);
        this.snackbar.success(`${file}.${kind} saved`);
        return;
      }
      this.cancelled = false;
      this.recording.set(`0 / ${p.total()}`);
      const done = await this.exporter.gif(
        this.target(),
        p,
        file,
        (k, n) => this.recording.set(`${k} / ${n}`),
        () => this.cancelled,
      );
      if (done) this.snackbar.success(`${file}.gif saved`);
    } catch {
      this.snackbar.error('The picture could not be created in this browser');
    } finally {
      this.recording.set('');
    }
  }

  protected cancel(): void {
    this.cancelled = true;
  }
}
