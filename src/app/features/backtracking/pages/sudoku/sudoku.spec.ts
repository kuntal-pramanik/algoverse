import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SudokuPage } from './sudoku';

describe('SudokuPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the 9×9 grid and reports invalid custom puzzles', async () => {
    const fixture = TestBed.createComponent(SudokuPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(81);
    const area = el.querySelector('textarea')!;
    area.value = '123';
    area.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('81');
  });
});
