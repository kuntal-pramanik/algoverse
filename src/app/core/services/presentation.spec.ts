import { TestBed } from '@angular/core/testing';
import { PresentationService } from './presentation';

describe('PresentationService', () => {
  it('switches the page class and follows the browser out of full screen', () => {
    const root = document.documentElement;
    const request = vi.fn(() => Promise.resolve());
    root.requestFullscreen = request;
    const s = TestBed.inject(PresentationService);
    s.toggle();
    expect([s.on(), root.classList.contains('presenting')]).toEqual([true, true]);
    expect(request).toHaveBeenCalled();
    document.dispatchEvent(new Event('fullscreenchange')); // Esc was pressed
    expect([s.on(), root.classList.contains('presenting')]).toEqual([false, false]);
    s.start();
    s.toggle();
    expect(s.on()).toBe(false);
  });
});
