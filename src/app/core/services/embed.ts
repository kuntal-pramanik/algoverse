import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

/** Every topic also lives under `/embed/<route>`: only the animation and its controls. */
export const EMBED_PATH = 'embed';

const isEmbed = (path: string) => path === `/${EMBED_PATH}` || path.startsWith(`/${EMBED_PATH}/`);

/** A topic address without the embed prefix (`/embed/sorting/quick?x` → `/sorting/quick?x`). */
export function withoutEmbed(path: string): string {
  return isEmbed(path.split(/[?#]/)[0]) ? path.slice(EMBED_PATH.length + 1) || '/' : path;
}

/** The embeddable address of a full link (`https://x/sorting/quick?v` → `https://x/embed/sorting/quick?v`). */
export function embedUrl(link: string): string {
  const u = new URL(link);
  if (!isEmbed(u.pathname)) u.pathname = `/${EMBED_PATH}${u.pathname}`;
  return u.toString();
}

const escapeAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** HTML to paste into a slide, a course page or a blog: an iframe with the run. */
export function embedCode(link: string, title: string): string {
  return `<iframe src="${escapeAttr(embedUrl(link))}" title="${escapeAttr(title)} – AlgoVerse" width="100%" height="560" style="border:0;border-radius:12px" loading="lazy"></iframe>`;
}

/** Whether the current page is shown embedded (no navigation, lesson or side panels). */
@Injectable({ providedIn: 'root' })
export class EmbedService {
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly on = computed(() => isEmbed(this.url().split(/[?#]/)[0]));
}
