import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConvexHullPage } from './convex-hull';

describe('ConvexHullPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the preset points and switches to Jarvis march', async () => {
    const fixture = TestBed.createComponent(ConvexHullPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('point-plane g.pt').length).toBe(16);
    expect(el.textContent).toContain('Graham');
    const radios = el.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios[1].click();
    await fixture.whenStable();
    expect(el.textContent).toContain('gift');
    (el.querySelector('[aria-label="Last step"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelectorAll('line.seg.vs-found').length).toBeGreaterThan(2);
  });

  it('shows a friendly error for bad input', async () => {
    const fixture = TestBed.createComponent(ConvexHullPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('point-input input') as HTMLInputElement;
    field.value = '10,10 500,20 30,30';
    field.dispatchEvent(new Event('input'));
    el.querySelector('point-input form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('off the plane');
  });
});
