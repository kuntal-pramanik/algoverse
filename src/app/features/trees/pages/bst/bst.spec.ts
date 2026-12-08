import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BstPage } from './bst';

describe('BstPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows the seeded tree and runs an insert from the form', async () => {
    const fixture = TestBed.createComponent(BstPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(10);
    el.querySelector('tree-ops form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('Goal: insert 45');
  });
});
