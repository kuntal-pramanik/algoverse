import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * The landing page is prerendered (fast first paint, SEO). Visualizer pages are
 * timer/animation heavy and fully client-side, so they render in the browser.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
