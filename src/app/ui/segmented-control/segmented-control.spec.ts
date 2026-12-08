import { TestBed } from '@angular/core/testing';
import { SegmentedControl } from './segmented-control';

describe('SegmentedControl', () => {
  it('selects an option', async () => {
    const fixture = TestBed.createComponent(SegmentedControl);
    fixture.componentRef.setInput('options', [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    fixture.componentRef.setInput('value', 'a');
    await fixture.whenStable();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    buttons[1].click();
    expect(fixture.componentInstance.value()).toBe('b');
  });
});
