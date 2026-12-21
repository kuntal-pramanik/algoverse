import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ThumbKind } from '../../shared/visual/thumb-kind';
import { THUMB_H, THUMB_W, seedOf, thumbPaths } from './thumb-paths';

/** Tiny decorative preview of a topic, tinted with the category colour (`--acc`). */
@Component({
  selector: 'topic-thumb',
  templateUrl: './topic-thumb.html',
  styleUrl: './topic-thumb.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopicThumb {
  readonly kind = input.required<ThumbKind>();
  /** Topic id: varies the picture within a kind. */
  readonly topic = input.required<string>();

  protected readonly viewBox = `0 0 ${THUMB_W} ${THUMB_H}`;
  protected readonly paths = computed(() => thumbPaths(this.kind(), seedOf(this.topic())));
}
