import { TestBed } from '@angular/core/testing';
import { CatalogService } from './catalog';

describe('CatalogService', () => {
  let service: CatalogService;

  beforeEach(() => {
    service = TestBed.inject(CatalogService);
  });

  it('groups every topic under a category', () => {
    const grouped = service.groups().reduce((n, g) => n + g.topics.length, 0);
    expect(grouped).toBe(service.topics().length);
  });

  it('has unique routes and ids', () => {
    const routes = service.topics().map((t) => t.route);
    const ids = service.topics().map((t) => t.id);
    expect(new Set(routes).size).toBe(routes.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('finds by route', () => {
    expect(service.byRoute('/sorting/quick?x=1')?.title).toBe('Quick Sort');
  });

  it('walks the learning path', () => {
    const path = service.path();
    expect(path.length).toBe(service.topics().length);
    expect(path[0].category).toBe('linear');
    const { prev, next } = service.neighbours(path[1].id);
    expect(prev?.id).toBe(path[0].id);
    expect(next?.id).toBe(path[2].id);
    expect(service.neighbours(path[0].id).prev).toBeUndefined();
  });

  it('provides a complete lesson for every topic', () => {
    for (const t of service.topics()) {
      const l = service.lesson(t.id);
      expect(l, t.id).toBeTruthy();
      expect(l!.topicId).toBe(t.id);
      expect(l!.steps.length).toBeGreaterThanOrEqual(3);
      expect(l!.concept.length).toBeGreaterThan(20);
    }
  });

  it('searches by title and tags', () => {
    expect(service.search('quick')[0].id).toBe('quick');
    expect(service.search('LIFO').some((t) => t.id === 'stack')).toBe(true);
    expect(service.search('zzzz')).toEqual([]);
  });
});
