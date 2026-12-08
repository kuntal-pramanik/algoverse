import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivitySelectionPage } from './activity-selection';

describe('ActivitySelectionPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the default input on the canvas', async () => {
    const fixture = TestBed.createComponent(ActivitySelectionPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.bar').length).toBeGreaterThan(0);
    expect(el.querySelector('input-panel')).toBeTruthy();
    fixture.destroy();
  });

  it('runs custom input and reports invalid input', async () => {
    const fixture = TestBed.createComponent(ActivitySelectionPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input-panel textarea, input-panel input') as HTMLInputElement;
    field.value = 'A 0-2, B 1-3';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    field.value = '#';
    field.dispatchEvent(new Event('input'));
    el.querySelector('input-panel form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.textContent).toContain('Select');
    fixture.destroy();
  });
});
