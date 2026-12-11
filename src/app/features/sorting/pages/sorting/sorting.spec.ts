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

  it('offers the sorted-input counterexample for quick sort and loads it', async () => {
    const fixture = TestBed.createComponent(SortingPage);
    fixture.componentRef.setInput('algo', 'quick');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector('counterexample-card');
    expect(card?.textContent).toContain('Already-sorted input');
    card!.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    const values = [...el.querySelectorAll('bar-chart .slot')].length;
    expect(values).toBe(14);
    fixture.componentRef.setInput('algo', 'bubble');
    await fixture.whenStable();
    expect(el.querySelector('counterexample-card')).toBeNull();
  });

  it('opens the numbers of a shared link', async () => {
    const fixture = TestBed.createComponent(SortingPage);
    fixture.componentRef.setInput('algo', 'bubble');
    fixture.componentRef.setInput('values', '30,10,20');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('bar-chart .slot').length).toBe(3);
    expect(el.querySelector('.predict-toggle')).toBeTruthy();
    expect(el.textContent).toContain('Sound');
  });
});
