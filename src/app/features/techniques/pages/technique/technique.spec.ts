import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TechniquePage } from './technique';

describe('TechniquePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the routed technique with its problem switcher', async () => {
    const fixture = TestBed.createComponent(TechniquePage);
    fixture.componentRef.setInput('technique', 'monotonic-stack');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[role="radio"]').length).toBe(2);
    expect(el.querySelectorAll('array-cells').length).toBe(3);
    expect(el.textContent).toContain('next greater');
  });

  it('runs the learner input and shows validation errors', async () => {
    const fixture = TestBed.createComponent(TechniquePage);
    fixture.componentRef.setInput('technique', 'kadane');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input.field') as HTMLInputElement;
    field.value = '3, oops';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('"oops"');

    field.value = '5, -9, 6';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelectorAll('array-cells .cell').length).toBe(3);
  });

  it('hides the problem switcher for single-mode techniques', async () => {
    const fixture = TestBed.createComponent(TechniquePage);
    fixture.componentRef.setInput('technique', 'dutch-flag');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="radio"]')).toBeNull();
  });
});
