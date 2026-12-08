import { TestBed } from '@angular/core/testing';
import { PatternAligner } from './pattern-aligner';

describe('PatternAligner', () => {
  it('renders text and slides the pattern to the shift', async () => {
    const fixture = TestBed.createComponent(PatternAligner);
    fixture.componentRef.setInput(
      'text',
      [...'ABCD'].map((v, i) => ({ id: `t${i}`, value: v })),
    );
    fixture.componentRef.setInput('pattern', [
      { id: 'p0', value: 'C', state: 'found' },
      { id: 'p1', value: 'D' },
    ]);
    fixture.componentRef.setInput('shift', 2);
    fixture.componentRef.setInput('pointers', [{ index: 2, label: 'i' }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.cell').length).toBe(6);
    const pattern = el.querySelector('.row.pattern') as HTMLElement;
    expect(pattern.style.transform).toBe('translateX(88px)');
    expect(el.querySelector('.vs-found')?.textContent).toContain('C');
    expect(el.textContent).toContain('shift 2');
  });
});
