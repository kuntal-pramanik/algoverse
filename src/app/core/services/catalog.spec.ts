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

  it('puts every category in one domain, keeping each domain contiguous', () => {
    const fromDomains = service.domains().flatMap((d) => d.groups.map((g) => g.category.id));
    expect(fromDomains).toEqual(service.categories().map((c) => c.id));
    expect(service.domains().length).toBeGreaterThan(1);
  });

  it('has unique routes and ids', () => {
    const routes = service.topics().map((t) => t.route);
    const ids = service.topics().map((t) => t.id);
    expect(new Set(routes).size).toBe(routes.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('finds by route', () => {
    expect(service.byRoute('/sorting/quick?x=1')?.title).toBe('Quick Sort');
    expect(service.byRoute('/embed/sorting/quick?x=1')?.title).toBe('Quick Sort');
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

  it('needs every typed word and forgives typos only when nothing matches exactly', () => {
    expect(service.search('tree b+')[0].id).toBe('b-plus-tree');
    expect(service.search('stable quick')).toEqual([]);
    expect(service.search('sort stable')[0].category).toBe('sorting');
    for (const [typed, id] of [
      ['djikstra', 'dijkstra'],
      ['fibonaci', 'fibonacci'],
      ['bubbel sort', 'bubble'],
      ['knapsak', 'knapsack'],
      ['consistant hashing', 'consistent-hashing'],
    ])
      expect(
        service
          .search(typed)
          .slice(0, 3)
          .map((t) => t.id),
        typed,
      ).toContain(id);
    expect(service.search('qwertyuiop')).toEqual([]);
  });

  it('offers real code in four languages for its code topics, mapped to pseudocode lines', () => {
    for (const id of ['bubble', 'selection', 'insertion', 'merge', 'quick', 'binary-search']) {
      const samples = service.code(id);
      expect(
        samples.map((s) => s.lang),
        id,
      ).toEqual(['python', 'javascript', 'java', 'cpp']);
      for (const s of samples) {
        expect(
          s.lines.some((l) => l.step !== undefined),
          `${id}/${s.lang}`,
        ).toBe(true);
        expect(s.lines.every((l) => l.step === undefined || l.step >= 0)).toBe(true);
      }
    }
    expect(service.code('stack')).toEqual([]);
  });

  it('runs the JavaScript samples correctly', () => {
    const load = (id: string, fn: string) => {
      const js = service.code(id).find((s) => s.lang === 'javascript')!;
      return new Function(`${js.lines.map((l) => l.text).join('\n')}; return ${fn};`)() as (
        a: number[],
        t?: number,
      ) => unknown;
    };
    const input = [5, -2, 9, 0, 5, 3, 12, -7];
    const sorted = [...input].sort((a, b) => a - b);
    for (const [id, fn] of [
      ['bubble', 'bubbleSort'],
      ['selection', 'selectionSort'],
      ['insertion', 'insertionSort'],
      ['merge', 'mergeSort'],
      ['quick', 'quickSort'],
    ]) {
      const a = [...input];
      load(id, fn)(a);
      expect(a, id).toEqual(sorted);
    }
    const s = [-7, -2, 0, 3, 5, 9, 12];
    expect(load('binary-search', 'binarySearch')(s, 9)).toBe(5);
    expect(load('binary-search', 'binarySearch')(s, 4)).toBe(-1);
    expect(load('linear-search', 'linearSearch')(s, 0)).toBe(2);
  });

  it('has counterexamples only for real topics', () => {
    for (const id of ['quick', 'interpolation-search', 'greedy-coin', 'dijkstra']) {
      const c = service.counterexample(id);
      expect(c?.topicId).toBe(id);
      expect(service.byId(id), id).toBeTruthy();
      expect(c!.why.length).toBeGreaterThan(40);
    }
    expect(service.counterexample('bubble')).toBeUndefined();
  });
});
