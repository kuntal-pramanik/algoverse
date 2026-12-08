import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * AlgoVerse brand mark: an "A" drawn as a tiny graph (three nodes, two edges and a
 * cross-edge) on a softly lit indigo tile, plus an optional wordmark.
 */
@Component({
  selector: 'logo',
  templateUrl: './logo.html',
  styleUrl: './logo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--logo-size.px]': 'size()' },
})
export class Logo {
  readonly size = input(32);
  readonly wordmark = input(true);
  readonly tagline = input<string | undefined>('DSA Visualizer');
}
