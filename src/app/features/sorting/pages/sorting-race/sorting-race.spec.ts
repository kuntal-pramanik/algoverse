import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SortingRacePage } from './sorting-race';

describe('SortingRacePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders two lanes with their bars and no predict toggle', async () => {
    const fixture = TestBed.createComponent(SortingRacePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const lanes = el.querySelectorAll('section.lane');
    expect(lanes.length).toBe(2);
    expect(lanes[0].textContent).toContain('Bubble');
    expect(lanes[1].textContent).toContain('Quick');
    expect(lanes[0].querySelectorAll('bar-chart .bar').length).toBe(16);
    expect(el.querySelector('.predict-toggle')).toBeNull();
  });

  it('marks the winner on the last step', async () => {
    const fixture = TestBed.createComponent(SortingRacePage);
    await fixture.whenStable();
    const page = fixture.componentInstance as unknown as { store: { player: { last(): void } } };
    page.store.player.last();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('section.lane .badge').length).toBe(2);
    expect(el.querySelector('section.lane.winner')?.textContent).toContain('Winner');
  });
});
