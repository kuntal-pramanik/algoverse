import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UnionFindPage } from './union-find';

describe('UnionFindPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('draws every element and the parent/rank arrays', async () => {
    const fixture = TestBed.createComponent(UnionFindPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(10);
    expect(el.textContent).toContain('parent[i]');
    expect(el.textContent).toContain('rank[i]');
  });
});
