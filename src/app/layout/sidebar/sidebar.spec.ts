import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogService } from '../../core/services/catalog';
import { LayoutPrefs } from '../../core/services/layout-prefs';
import { Sidebar } from './sidebar';

describe('Sidebar', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('starts with every category collapsed and expands on click', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.topics a').length).toBe(0);
    (el.querySelector('button.group') as HTMLButtonElement).click();
    await fixture.whenStable();
    const first = TestBed.inject(CatalogService).groups()[0];
    expect(el.querySelectorAll('.topics a').length).toBe(first.topics.length);
    expect(el.textContent).not.toContain('✓');
  });

  it('filters topics by the query (expanding matches)', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'dijkstra';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const links = el.querySelectorAll('.topics a');
    expect(links.length).toBe(1);
    expect(links[0].textContent).toContain('Dijkstra');
  });

  it('switches to the rail and opens a category flyout', async () => {
    TestBed.inject(LayoutPrefs).setSidebarCollapsed(true);
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('nav.rail')).toBeTruthy();
    const btn = el.querySelector('button.rail-btn') as HTMLButtonElement;
    btn.click();
    await fixture.whenStable();
    const fly = el.querySelector('.flyout');
    expect(fly).toBeTruthy();
    const first = TestBed.inject(CatalogService).groups()[0];
    expect(fly!.querySelectorAll('a').length).toBe(first.topics.length);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('.flyout')).toBeNull();
  });
});
