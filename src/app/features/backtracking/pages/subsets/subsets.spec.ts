import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SubsetsPage } from './subsets';

describe('SubsetsPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows the recursion tree root and results after the last frame', async () => {
    const fixture = TestBed.createComponent(SubsetsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(1);
    (
      fixture.componentInstance as unknown as { store: { player: { last(): void } } }
    ).store.player.last();
    await fixture.whenStable();
    expect(el.querySelectorAll('g.node').length).toBe(15);
    expect(el.querySelectorAll('li.result').length).toBe(8);
  });
});
