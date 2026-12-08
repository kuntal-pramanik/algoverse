import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NQueensPage } from './n-queens';

describe('NQueensPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the board and validates N', async () => {
    const fixture = TestBed.createComponent(NQueensPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(36);
    const field = el.querySelector('input[aria-label="Board size"]') as HTMLInputElement;
    field.value = '20';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('4 to 8');
  });
});
