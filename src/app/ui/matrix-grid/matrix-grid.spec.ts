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

  it('builds block gaps into the grid tracks so every cell keeps its size', async () => {
    const fixture = TestBed.createComponent(MatrixGrid);
    const row = Array.from({ length: 6 }, (_, c) => ({ value: c }));
    fixture.componentRef.setInput(
      'rows',
      Array.from({ length: 6 }, () => row),
    );
    fixture.componentRef.setInput('block', 3);
    fixture.componentRef.setInput('blockGap', 8);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const wrap = el.querySelector('.grid-wrap') as HTMLElement;
    expect(wrap.style.gridTemplateColumns).toBe(
      'var(--size) var(--size) var(--size) calc(var(--size) + 8px) var(--size) var(--size)',
    );
    const cells = el.querySelectorAll('.cell');
    expect(cells[3].classList.contains('block-col')).toBe(true);
    expect(cells[2].classList.contains('block-col')).toBe(false);
    expect(cells[18].classList.contains('block-row')).toBe(true);
    expect(cells[17].classList.contains('block-row')).toBe(false);
  });

  it('has square cells unless a row height is given', async () => {
    const fixture = TestBed.createComponent(MatrixGrid);
    fixture.componentRef.setInput('rows', [[{ value: 1 }]]);
    fixture.componentRef.setInput('cellSize', 80);
    await fixture.whenStable();
    const style = (fixture.nativeElement as HTMLElement).style;
    expect(style.getPropertyValue('--row')).toBe('80px');
    fixture.componentRef.setInput('rowHeight', 40);
    await fixture.whenStable();
    expect(style.getPropertyValue('--row')).toBe('40px');
  });

  it('tells the style sheet how far cells may shrink on narrow screens', async () => {
    const fixture = TestBed.createComponent(MatrixGrid);
    const wrap = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.grid-wrap')!.style;
    fixture.componentRef.setInput('rows', [[{ value: 7 }, { value: 12 }, { value: 9 }]]);
    fixture.componentRef.setInput('rowHeaders', ['CAT']);
    await fixture.whenStable();
    expect([wrap().getPropertyValue('--cols'), wrap().getPropertyValue('--min')]).toEqual([
      '3',
      '28px',
    ]);
    // padding 8 + two gaps of 4 + header (3 letters, padding, gap)
    expect(wrap().getPropertyValue('--taken')).toBe('54px');
    fixture.componentRef.setInput('rows', [[{ value: 'k=1234' }]]);
    await fixture.whenStable();
    expect(wrap().getPropertyValue('--min')).toBe('44px'); // long text keeps the full size
    fixture.componentRef.setInput('fit', true);
    await fixture.whenStable();
    expect(wrap().getPropertyValue('--min')).toBe('6px');
  });
});
