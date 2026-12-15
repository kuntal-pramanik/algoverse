import { TestBed } from '@angular/core/testing';
import { ArrayCells } from './array-cells';

describe('ArrayCells', () => {
  it('renders cells and pointers', async () => {
    const fixture = TestBed.createComponent(ArrayCells);
    fixture.componentRef.setInput('cells', [
      { id: 'a', value: 4 },
      { id: 'b', value: 9, state: 'found' },
    ]);
    fixture.componentRef.setInput('pointers', [{ index: 1, label: 'mid' }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.cell').length).toBe(2);
    expect(el.querySelector('.vs-found')?.textContent).toContain('9');
    expect(el.querySelector('.ptr')?.textContent).toContain('mid');
  });

  it('shrinks long values so they fit their box', async () => {
    const fixture = TestBed.createComponent(ArrayCells);
    fixture.componentRef.setInput('cells', [
      { id: 'a', value: 4 },
      { id: 'b', value: 'key=123' },
    ]);
    await fixture.whenStable();
    const [short, long] = fixture.nativeElement.querySelectorAll('.v') as NodeListOf<HTMLElement>;
    expect(short.style.fontSize).toBe('');
    expect(parseFloat(long.style.fontSize)).toBeLessThan(56 * 0.3);
  });
});
