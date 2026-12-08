import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { KnightsTourPage } from './knights-tour';

describe('KnightsTourPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders a 5×5 board and rejects plain backtracking on big boards', async () => {
    const fixture = TestBed.createComponent(KnightsTourPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(25);

    const size = el.querySelector('input[aria-label="Board size"]') as HTMLInputElement;
    size.value = '8';
    size.dispatchEvent(new Event('input'));
    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[1].click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Plain backtracking is limited');
  });
});
