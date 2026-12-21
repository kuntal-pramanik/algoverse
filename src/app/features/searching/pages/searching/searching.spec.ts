import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SearchingPage } from './searching';

describe('SearchingPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders cells for the routed algorithm', async () => {
    const fixture = TestBed.createComponent(SearchingPage);
    fixture.componentRef.setInput('algo', 'binary');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('array-cells .cell').length).toBe(16);
    expect(el.textContent).toContain('mid');
  });

  it('navigates when another algorithm is chosen', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SearchingPage);
    await fixture.whenStable();
    const radios = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[role="radio"]',
    );
    radios[3].click();
    expect(nav).toHaveBeenCalledWith(['/searching', 'interpolation']);
  });

  it('loads the outlier counterexample for interpolation search', async () => {
    const fixture = TestBed.createComponent(SearchingPage);
    fixture.componentRef.setInput('algo', 'interpolation');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('counterexample-card button')!.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('array-cells .cell').length).toBe(16);
    expect(el.querySelector('.target b')?.textContent).toBe('15');
  });

  it('opens the numbers and target of a shared link', async () => {
    const fixture = TestBed.createComponent(SearchingPage);
    fixture.componentRef.setInput('algo', 'binary');
    fixture.componentRef.setInput('values', '2,4,6,8,10');
    fixture.componentRef.setInput('target', '8');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('array-cells .cell').length).toBe(5);
    expect(el.querySelector('.target b')?.textContent).toBe('8');
  });
});
