import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DpPage } from './dp';

describe('DpPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the table for the routed problem', async () => {
    const fixture = TestBed.createComponent(DpPage);
    fixture.componentRef.setInput('algo', 'lcs');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    // (7 + 1) × (6 + 1) cells
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(56);
    expect(el.querySelector('input[aria-label="First word"]')).toBeTruthy();
  });

  it('navigates when another problem is chosen', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DpPage);
    await fixture.whenStable();
    const radios = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[role="radio"]',
    );
    radios[2].click();
    expect(nav).toHaveBeenCalledWith(['/dp', 'knapsack']);
  });
});
