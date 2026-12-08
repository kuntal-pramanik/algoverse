import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TriePage } from './trie';

describe('TriePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('lists stored words and shows validation errors', async () => {
    const fixture = TestBed.createComponent(TriePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('tool');
    const input = el.querySelector('tree-ops input') as HTMLInputElement;
    input.value = 'abc1';
    input.dispatchEvent(new Event('input'));
    el.querySelector('tree-ops form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('letters');
  });
});
