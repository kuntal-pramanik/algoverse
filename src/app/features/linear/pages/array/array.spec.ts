import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ArrayPage } from './array';

describe('ArrayPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders cells and validates input', async () => {
    const fixture = TestBed.createComponent(ArrayPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('array-cells .cell').length).toBeGreaterThan(5);
    const index = el.querySelector('input[aria-label="Index"]') as HTMLInputElement;
    index.value = '99';
    index.dispatchEvent(new Event('input'));
    (el.querySelectorAll('form')[0] as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Index must be');
  });

  it('loads a custom array', async () => {
    const fixture = TestBed.createComponent(ArrayPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const list = el.querySelector('input[aria-label="Custom array"]') as HTMLInputElement;
    list.value = '1, 2, 3';
    list.dispatchEvent(new Event('input'));
    (el.querySelectorAll('form')[1] as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelectorAll('array-cells .cell').length).toBe(3);
  });
});
