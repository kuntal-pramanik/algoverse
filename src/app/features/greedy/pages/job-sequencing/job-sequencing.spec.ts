import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { JobSequencingPage } from './job-sequencing';

describe('JobSequencingPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the default input on the canvas', async () => {
    const fixture = TestBed.createComponent(JobSequencingPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('li.job').length).toBeGreaterThan(0);
    expect(el.querySelector('input-panel')).toBeTruthy();
    fixture.destroy();
  });

  it('runs custom input and reports invalid input', async () => {
    const fixture = TestBed.createComponent(JobSequencingPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input-panel textarea, input-panel input') as HTMLInputElement;
    field.value = 'J1 1 10, J2 1 20';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    field.value = '#';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.textContent).toContain('Schedule');
    fixture.destroy();
  });
});
