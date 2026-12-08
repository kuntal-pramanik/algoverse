import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MergeListsPage } from './merge-lists';

describe('MergeListsPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows both lists plus the dummy node and merges custom input', async () => {
    const fixture = TestBed.createComponent(MergeListsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(10);
    const a = el.querySelector('input[aria-label="List a"]') as HTMLInputElement;
    a.value = '6, 2';
    a.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('sorted for you');
    expect(el.textContent).toContain('2 → 2 → 3 → 6');
  });
});
