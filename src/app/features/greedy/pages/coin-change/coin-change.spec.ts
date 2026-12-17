import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CoinChangePage } from './coin-change';

describe('CoinChangePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the default input on the canvas', async () => {
    const fixture = TestBed.createComponent(CoinChangePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.cell').length).toBeGreaterThan(0);
    expect(el.querySelector('input-panel')).toBeTruthy();
    fixture.destroy();
  });

  it('runs custom input and reports invalid input', async () => {
    const fixture = TestBed.createComponent(CoinChangePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input-panel textarea, input-panel input') as HTMLInputElement;
    field.value = '1, 3, 4';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    field.value = '#';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.textContent).toContain('Make change');
    fixture.destroy();
  });

  it('loads the coins where greedy is not optimal', async () => {
    const fixture = TestBed.createComponent(CoinChangePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('counterexample-card button')!.click();
    await fixture.whenStable();
    const page = fixture.componentInstance as unknown as {
      store: { text(): string; number(): number };
    };
    expect(page.store.text()).toBe('1, 3, 4');
    expect(page.store.number()).toBe(6);
    fixture.destroy();
  });
});
