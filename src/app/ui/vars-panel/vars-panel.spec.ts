import { TestBed } from '@angular/core/testing';
import { VarsPanel } from './vars-panel';

describe('VarsPanel', () => {
  it('renders variables', async () => {
    const fixture = TestBed.createComponent(VarsPanel);
    fixture.componentRef.setInput('vars', { i: 3, found: true, x: null });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('i');
    expect(text).toContain('true');
    expect(text).toContain('∅');
  });

  it('shows empty hint', async () => {
    const fixture = TestBed.createComponent(VarsPanel);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No variables');
  });
});
