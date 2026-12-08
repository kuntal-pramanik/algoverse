import { TestBed } from '@angular/core/testing';
import { CellRef, MatrixGrid } from './matrix-grid';

describe('MatrixGrid', () => {
  it('renders headers and cells and emits clicks when interactive', async () => {
    const fixture = TestBed.createComponent(MatrixGrid);
    fixture.componentRef.setInput('rows', [
      [{ value: 1 }, { value: 2, state: 'active' }],
      [{ value: 3 }, { value: 4 }],
    ]);
    fixture.componentRef.setInput('colHeaders', ['a', 'b']);
    fixture.componentRef.setInput('rowHeaders', ['x', 'y']);
    fixture.componentRef.setInput('interactive', true);
    const clicks: CellRef[] = [];
    fixture.componentInstance.cellClick.subscribe((c) => clicks.push(c));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const cells = el.querySelectorAll('.cell');
    expect(cells.length).toBe(4);
    expect(el.querySelector('.vs-active')?.textContent).toContain('2');
    cells[3].dispatchEvent(new Event('pointerdown'));
    expect(clicks).toEqual([{ row: 1, col: 1 }]);
  });
});
