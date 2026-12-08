import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { QueuePage } from './queue';

describe('QueuePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows the ring in circular mode and hides it in linear mode', async () => {
    const fixture = TestBed.createComponent(QueuePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ring-buffer')).toBeTruthy();
    const radios = el.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios[1].click();
    await fixture.whenStable();
    expect(el.querySelector('ring-buffer')).toBeNull();
    expect(el.querySelectorAll('array-cells .cell').length).toBe(8);
  });

  it('validates capacity', async () => {
    const fixture = TestBed.createComponent(QueuePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const cap = el.querySelector('input[aria-label="Capacity"]') as HTMLInputElement;
    cap.value = '50';
    cap.dispatchEvent(new Event('input'));
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Capacity');
  });
});
