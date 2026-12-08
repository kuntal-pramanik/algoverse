import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SortingPage } from './sorting';

describe('SortingPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders bars for the routed algorithm', async () => {
    const fixture = TestBed.createComponent(SortingPage);
    fixture.componentRef.setInput('algo', 'quick');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('bar-chart .slot').length).toBeGreaterThan(3);
    expect(el.textContent).toContain('pivot');
  });

  it('navigates when another algorithm is chosen', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SortingPage);
    await fixture.whenStable();
    const radios = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[role="radio"]',
    );
    radios[2].click();
    expect(nav).toHaveBeenCalledWith(['/sorting', 'insertion']);
  });
});
