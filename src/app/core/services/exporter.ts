import { ApplicationRef, DOCUMENT, Injectable, inject } from '@angular/core';
import { FramePlayer } from '../../shared/player/step-player';
import { GifEncoder } from '../../shared/export/gif';

/** Longest GIF in frames; longer runs are thinned out evenly. */
export const MAX_GIF_FRAMES = 160;
const GIF_WIDTH = 760;
const MARGIN = 16;

interface Picture {
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

/**
 * Saves what the canvas shows. The element is copied into an SVG `foreignObject` together with the
 * page's own style sheets and fonts, which the browser can draw without any library or server.
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly doc = inject(DOCUMENT);
  private readonly app = inject(ApplicationRef);
  /** Embedded font files by address; they never change. */
  private readonly fonts = new Map<string, Promise<string>>();

  async svg(el: HTMLElement, name: string): Promise<void> {
    const { text } = this.copy(el, await this.collectStyles(), widthOf(el));
    this.download(new Blob([text], { type: 'image/svg+xml' }), `${name}.svg`);
  }

  async png(el: HTMLElement, name: string): Promise<void> {
    const css = await this.collectStyles();
    const canvas = await this.draw(this.picture(el, css, widthOf(el)), 2);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('The picture could not be created.');
    this.download(blob, `${name}.png`);
  }

  /**
   * Plays the run step by step and records every step. `cancelled` is asked between frames.
   * Returns false when it was cancelled.
   */
  async gif(
    el: HTMLElement,
    player: FramePlayer,
    name: string,
    progress: (done: number, total: number) => void,
    cancelled: () => boolean,
  ): Promise<boolean> {
    const back = player.index();
    const steps = pickSteps(player.total());
    const shots: ImageData[] = [];
    let width: number;
    let height: number;
    try {
      // first find the largest size, so no step is cut off
      const css = await this.collectStyles();
      const size = { w: 0, h: 0 };
      for (const [k, i] of steps.entries()) {
        player.seek(i);
        this.app.tick();
        size.w = Math.max(size.w, widthOf(el));
        size.h = Math.max(size.h, el.offsetHeight);
        if (k % 10 === 9) await pause(); // many updates in one go look like an endless loop
        if (cancelled()) return false;
      }
      const scale = Math.min(1, GIF_WIDTH / (size.w + 2 * MARGIN));
      width = Math.round((size.w + 2 * MARGIN) * scale);
      height = Math.round((size.h + 2 * MARGIN) * scale);
      for (const [k, i] of steps.entries()) {
        if (cancelled()) return false;
        player.seek(i);
        this.app.tick();
        const canvas = await this.draw(this.picture(el, css, size.w), scale, width, height);
        shots.push(canvas.getContext('2d')!.getImageData(0, 0, width, height));
        progress(k + 1, steps.length);
      }
    } finally {
      player.seek(back);
    }
    const every = Math.max(1, Math.floor(shots.length / 12));
    const gif = new GifEncoder(
      width,
      height,
      shots.filter((_, i) => i % every === 0).map((s) => s.data),
    );
    for (const [k, s] of shots.entries()) {
      gif.add({ pixels: s.data, delayMs: k === shots.length - 1 ? 3000 : 900 });
      if (k % 8 === 0) await pause(); // keep the page responsive
    }
    this.download(new Blob([gif.finish()], { type: 'image/gif' }), `${name}.gif`);
    return true;
  }

  private picture(el: HTMLElement, css: string, wide: number): Picture {
    const { text, width, height } = this.copy(el, css, wide);
    return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text), width, height };
  }

  private copy(
    el: HTMLElement,
    css: string,
    width: number,
  ): { text: string; width: number; height: number } {
    const root = this.doc.documentElement;
    const view = this.doc.defaultView!;
    const height = el.offsetHeight;
    const node = el.cloneNode(true) as HTMLElement;
    node.style.width = `${width}px`;
    node.style.margin = '0';
    const xhtml = new view.XMLSerializer().serializeToString(node);
    const background = view.getComputedStyle(this.doc.body).backgroundColor;
    const w = width + 2 * MARGIN;
    const h = height + 2 * MARGIN;
    // the svg element is :root here, so theme classes and custom properties keep working
    const text = `<svg xmlns="http://www.w3.org/2000/svg" class="${root.className}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}
*,*::before,*::after{animation:none!important;transition:none!important}
.tools,.nav{display:none!important}</style><rect width="100%" height="100%" fill="${background}"/><foreignObject x="${MARGIN}" y="${MARGIN}" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="color:var(--text);font-family:var(--font-sans);font-size:16px;line-height:1.5;text-align:left">${xhtml}</div></foreignObject></svg>`;
    return { text, width: w, height: h };
  }

  private async draw(
    p: Picture,
    scale: number,
    width = Math.round(p.width * scale),
    height = Math.round(p.height * scale),
  ): Promise<HTMLCanvasElement> {
    const img = new this.doc.defaultView!.Image();
    await new Promise<void>((done, fail) => {
      img.onload = () => done();
      img.onerror = () => fail(new Error('This browser cannot draw the picture.'));
      img.src = p.url;
    });
    const canvas = this.doc.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This browser cannot draw the picture.');
    ctx.fillStyle = this.doc.defaultView!.getComputedStyle(this.doc.body).backgroundColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, p.width * scale, p.height * scale);
    return canvas;
  }

  /** All style rules of the page as it is now (topics bring their own later on); fonts are embedded, since pictures cannot load files. */
  private async collectStyles(): Promise<string> {
    const rules: string[] = [];
    const fonts: Promise<string>[] = [];
    for (const sheet of Array.from(this.doc.styleSheets)) {
      let list: CSSRule[];
      try {
        list = Array.from(sheet.cssRules);
      } catch {
        continue; // a sheet from another site
      }
      for (const rule of list) {
        if (rule.cssText.startsWith('@font-face')) fonts.push(this.embed(rule.cssText, sheet.href));
        else rules.push(rule.cssText);
      }
    }
    return [...(await Promise.all(fonts)), ...rules].filter(Boolean).join('\n');
  }

  private async embed(rule: string, base: string | null): Promise<string> {
    // only the basic Latin subset: the others are large and not needed for the interface
    if (!/U\+0+-0*FF|U\+0000-00FF/i.test(rule) && /unicode-range/i.test(rule)) return '';
    const url = /url\("?([^")]+)"?\)/.exec(rule)?.[1];
    if (!url) return '';
    const known = this.fonts.get(rule) ?? this.load(rule, url, base);
    this.fonts.set(rule, known);
    return known;
  }

  private async load(rule: string, url: string, base: string | null): Promise<string> {
    try {
      const file = await fetch(new URL(url, base ?? this.doc.baseURI));
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      return rule.replace(url, `data:font/woff2;base64,${btoa(binary)}`);
    } catch {
      return '';
    }
  }

  private download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/** Steps to record: all of them, or evenly spread ones that include the first and the last. */
export function pickSteps(total: number, max = MAX_GIF_FRAMES): number[] {
  if (total <= max) return Array.from({ length: total }, (_, i) => i);
  return Array.from({ length: max }, (_, i) => Math.round((i * (total - 1)) / (max - 1)));
}

/** Width at which nothing of the element has to scroll sideways. */
function widthOf(el: HTMLElement): number {
  let hidden = 0;
  for (const x of Array.from(el.querySelectorAll('*'))) {
    const more = x.scrollWidth - x.clientWidth;
    if (x.clientWidth > 0 && more > hidden && /auto|scroll/.test(getComputedStyle(x).overflowX))
      hidden = more;
  }
  // in a race both lanes have to grow
  return Math.min(2400, el.offsetWidth + hidden * (el.querySelector('.lanes') ? 2 : 1));
}

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));
