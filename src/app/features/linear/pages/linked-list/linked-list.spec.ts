import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LinkedListPage } from './linked-list';

describe('LinkedListPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders nodes and switches to circular (no null node)', async () => {
    const fixture = TestBed.createComponent(LinkedListPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('graph-canvas g.node').length).toBeGreaterThan(3);
    expect(el.textContent).toContain('null');
    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[2].click();
    await fixture.whenStable();
    expect(el.querySelectorAll('graph-canvas g.node').length).toBe(5);
  });

  it('validates the index', async () => {
    const fixture = TestBed.createComponent(LinkedListPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const idx = el.querySelector('input[aria-label="Index"]') as HTMLInputElement;
    idx.value = '-3';
    idx.dispatchEvent(new Event('input'));
    (
      [...el.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Delete at'),
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Index must be');
  });
});
