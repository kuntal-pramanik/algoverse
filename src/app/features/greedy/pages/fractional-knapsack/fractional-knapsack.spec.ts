import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FractionalKnapsackPage } from './fractional-knapsack';

describe('FractionalKnapsackPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the default input on the canvas', async () => {
    const fixture = TestBed.createComponent(FractionalKnapsackPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.item').length).toBeGreaterThan(0);
    expect(el.querySelector('input-panel')).toBeTruthy();
    fixture.destroy();
  });

  it('runs custom input and reports invalid input', async () => {
    const fixture = TestBed.createComponent(FractionalKnapsackPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input-panel textarea, input-panel input') as HTMLInputElement;
    field.value = '5/50, 10/60';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    field.value = '#';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.textContent).toContain('Fill bag');
    fixture.destroy();
  });
});
