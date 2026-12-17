import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot } from '@angular/router';
import { CatalogService } from './catalog';
import { APP_DESCRIPTION, APP_TITLE, TopicTitleStrategy } from './topic-title';

describe('TopicTitleStrategy', () => {
  const at = (url: string) =>
    ({ url, root: { children: [], data: {} } }) as unknown as RouterStateSnapshot;

  it('gives every topic its own title and description', () => {
    const strategy = TestBed.inject(TopicTitleStrategy);
    const seen = new Set<string>();
    for (const t of TestBed.inject(CatalogService).topics()) {
      strategy.updateTitle(at(`/${t.route}?values=1,2&step=3`));
      const title = TestBed.inject(Title).getTitle();
      expect(title).toContain(t.title);
      seen.add(title);
      expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe(t.summary);
    }
    expect(seen.size).toBe(TestBed.inject(CatalogService).topics().length);
  });

  it('falls back to the app title elsewhere', () => {
    TestBed.inject(TopicTitleStrategy).updateTitle(at('/'));
    expect(TestBed.inject(Title).getTitle()).toBe(APP_TITLE);
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe(APP_DESCRIPTION);
  });
});
