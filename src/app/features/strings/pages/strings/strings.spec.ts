import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { StringsPage } from './strings';

describe('StringsPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the aligner for matchers and a single row for manacher', async () => {
    const fixture = TestBed.createComponent(StringsPage);
    fixture.componentRef.setInput('algo', 'kmp');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('pattern-aligner, array-cells')).toBeTruthy();
    expect(el.querySelector('input[aria-label="Pattern"]')).toBeTruthy();

    fixture.componentRef.setInput('algo', 'manacher');
    await fixture.whenStable();
    expect(el.querySelector('input[aria-label="Pattern"]')).toBeNull();
  });

  it('shows validation errors and navigates between algorithms', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(StringsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const pattern = el.querySelector('input[aria-label="Pattern"]') as HTMLInputElement;
    pattern.value = 'THIS-PATTERN-IS-TOO-LONG';
    pattern.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('12');

    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[3].click();
    expect(nav).toHaveBeenCalledWith(['/strings', 'boyer-moore']);
  });
});
