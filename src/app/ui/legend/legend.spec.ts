import { TestBed } from '@angular/core/testing';
import { Legend } from './legend';

describe('Legend', () => {
  it('renders items', async () => {
    const fixture = TestBed.createComponent(Legend);
    fixture.componentRef.setInput('items', [{ state: 'compare', label: 'Comparing' }]);
    await fixture.whenStable();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.vs-compare')?.textContent,
    ).toContain('Comparing');
  });
});
