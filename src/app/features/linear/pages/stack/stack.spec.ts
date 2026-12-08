import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StackPage } from './stack';

describe('StackPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the stack and disables pop when empty', async () => {
    const fixture = TestBed.createComponent(StackPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('stack-view .plate').length).toBeGreaterThan(0);
    const list = el.querySelector('input[aria-label="Custom stack"]') as HTMLInputElement;
    list.value = '';
    list.dispatchEvent(new Event('input'));
    el.querySelectorAll('form')[2].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const pop = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Pop',
    ) as HTMLButtonElement;
    expect(pop.disabled).toBe(true);
  });

  it('runs the bracket checker', async () => {
    const fixture = TestBed.createComponent(StackPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('stack-view .scan')).toBeTruthy();
  });
});
