import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MathPage } from './math';

describe('MathPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders each topic with its controls', async () => {
    const fixture = TestBed.createComponent(MathPage);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(el.querySelector('matrix-grid')).toBeTruthy();

    fixture.componentRef.setInput('topic', 'gcd');
    await fixture.whenStable();
    expect(el.querySelector('input[aria-label="a"]')).toBeTruthy();
    expect(el.querySelector('table.steps')).toBeTruthy();

    fixture.componentRef.setInput('topic', 'bits');
    await fixture.whenStable();
    expect(el.querySelectorAll('[aria-label="Bit operation"] button').length).toBeGreaterThan(10);
    expect(el.querySelectorAll('array-cells').length).toBeGreaterThan(0);
  });

  it('shows friendly validation errors and navigates', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MathPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const n = el.querySelector('input[aria-label="n"]') as HTMLInputElement;
    n.value = '5000';
    n.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('200');

    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[2].click();
    expect(nav).toHaveBeenCalledWith(['/math', 'fast-power']);
  });
});
