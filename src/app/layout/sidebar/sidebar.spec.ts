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

  it('starts with every domain collapsed and opens domain, then category, on click', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const catalog = TestBed.inject(CatalogService);
    expect(el.querySelectorAll('button.domain').length).toBe(catalog.domains().length);
    expect(el.querySelectorAll('button.group').length).toBe(0);
    expect(el.querySelector('.collapse-all')).toBeNull();

    (el.querySelector('button.domain') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelectorAll('button.group').length).toBe(catalog.domains()[0].groups.length);
    expect(el.querySelectorAll('.topics a').length).toBe(0);

    (el.querySelector('button.group') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.topics a').length).toBe(catalog.groups()[0].topics.length);
    expect(el.querySelector('button.group')!.classList).toContain('expanded');
    expect(el.textContent).not.toContain('✓');
  });

  it('collapses every domain and category at once', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button.domain') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('button.group') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('.collapse-all') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelectorAll('button.group').length).toBe(0);
    expect(el.querySelector('.collapse-all')).toBeNull();
  });

  it('filters topics by the query (expanding matches)', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'huffman';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const links = el.querySelectorAll('.topics a');
    expect(links.length).toBe(1);
    expect(links[0].textContent).toContain('Huffman');
    expect(el.querySelectorAll('button.domain').length).toBe(1);
  });

  it('switches to the rail and opens a category flyout', async () => {
    TestBed.inject(LayoutPrefs).setSidebarCollapsed(true);
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('nav.rail')).toBeTruthy();
    expect(el.querySelectorAll('.sep').length).toBe(
      TestBed.inject(CatalogService).domains().length,
    );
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
