import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CycleDetectionPage } from './cycle-detection';

describe('CycleDetectionPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the list with a back-edge and validates the loop index', async () => {
    const fixture = TestBed.createComponent(CycleDetectionPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(8);
    expect(el.textContent).toContain('tail → index 3');
    const loop = el.querySelector('input[aria-label="Loop entry index"]') as HTMLInputElement;
    loop.value = '42';
    loop.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('index from 0');
  });
});
