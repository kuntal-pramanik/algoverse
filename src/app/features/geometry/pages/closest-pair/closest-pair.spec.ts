import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClosestPairPage } from './closest-pair';

describe('ClosestPairPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('runs divide & conquer on the cluster preset and shows the best pair', async () => {
    const fixture = TestBed.createComponent(ClosestPairPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('point-plane g.pt').length).toBe(12);
    expect(el.textContent).toContain('divide and conquer');
    (el.querySelector('[aria-label="Last step"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Closest pair');
    expect(el.querySelectorAll('g.pt.vs-found').length).toBe(2);
  });
});
