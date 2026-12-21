import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogService } from '../../../../core/services/catalog';
import { HomePage } from './home';

describe('HomePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('lists every topic as a card, with no progress tracking', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const catalog = TestBed.inject(CatalogService);
    expect(el.querySelectorAll('a.card').length).toBe(catalog.topics().length);
    expect(el.querySelectorAll('a.card topic-thumb svg').length).toBe(catalog.topics().length);
    expect(el.textContent).not.toContain('✓');
    expect(el.textContent).not.toContain('progress');
  });

  it('"Explore all topics" scrolls to the explorer and focuses its search', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el); // getElementById needs the element in the document
    const section = el.querySelector('#topics') as HTMLElement;
    const scroll = vi.fn();
    section.scrollIntoView = scroll;
    const explore = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Explore all topics'),
    )!;
    explore.click();
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(document.activeElement).toBe(section.querySelector('input[type="search"]'));
    el.remove();
  });

  it('filters by area, category and search', async () => {
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const catalog = TestBed.inject(CatalogService);
    const first = catalog.domains()[0];
    expect(el.querySelectorAll('.domain-title').length).toBe(catalog.domains().length);
    expect(el.querySelectorAll('.fchip').length).toBe(0);

    const areas = el.querySelectorAll<HTMLButtonElement>('.dchip');
    areas[1].click(); // first area
    await fixture.whenStable();
    const inArea = first.groups.reduce((n, g) => n + g.topics.length, 0);
    expect(el.querySelectorAll('a.card').length).toBe(inArea);
    const chips = el.querySelectorAll<HTMLButtonElement>('.fchip');
    expect(chips.length).toBe(first.groups.length + 1);
    chips[1].click(); // first category
    await fixture.whenStable();
    expect(el.querySelectorAll('a.card').length).toBe(catalog.groups()[0].topics.length);

    areas[0].click();
    const input = el.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'manacher';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelectorAll('a.card').length).toBe(1);

    input.value = 'belman frod'; // typing slips are forgiven
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelector('a.card')?.textContent).toContain('Bellman-Ford');

    input.value = 'zzzz';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.textContent).toContain('No topics match');
  });
});
