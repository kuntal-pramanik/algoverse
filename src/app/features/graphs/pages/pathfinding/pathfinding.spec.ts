import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GRID_COLS, GRID_ROWS } from '../../state/pathfinding-store';
import { PathfindingPage } from './pathfinding';

describe('PathfindingPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the grid and paints walls', async () => {
    const fixture = TestBed.createComponent(PathfindingPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const cells = el.querySelectorAll('matrix-grid .cell');
    expect(cells.length).toBe(GRID_ROWS * GRID_COLS);
    const before = el.querySelectorAll('matrix-grid .vs-wall').length;
    cells[GRID_COLS + 1].dispatchEvent(new Event('pointerdown'));
    await fixture.whenStable();
    expect(el.querySelectorAll('matrix-grid .vs-wall').length).toBe(before + 1);
  }, 15_000); // renders a 17×35 grid – allow headroom when the suite runs in parallel
});
