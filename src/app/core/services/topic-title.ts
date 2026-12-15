import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { CatalogService } from './catalog';

export const APP_TITLE = 'AlgoVerse · DSA Visualizer';
export const APP_DESCRIPTION =
  'Interactive, animated visualizations of data structures and algorithms.';

/**
 * Browser title and description of every page, taken from the catalog (the same topic data the
 * sidebar uses), so a new topic needs no extra route configuration.
 */
@Injectable({ providedIn: 'root' })
export class TopicTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly catalog = inject(CatalogService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const topic = this.catalog.byRoute(snapshot.url);
    const title = topic ? `${topic.title} · AlgoVerse` : (this.buildTitle(snapshot) ?? APP_TITLE);
    const description = topic?.summary ?? APP_DESCRIPTION;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
  }
}
