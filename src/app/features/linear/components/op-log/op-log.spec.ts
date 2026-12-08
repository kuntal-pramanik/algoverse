import { TestBed } from '@angular/core/testing';
import { OpLog } from './op-log';

describe('OpLog', () => {
  it('lists entries with the latest highlighted', async () => {
    const fixture = TestBed.createComponent(OpLog);
    fixture.componentRef.setInput('entries', [
      { id: 2, label: 'pop()' },
      { id: 1, label: 'push(3)' },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('li').length).toBe(2);
    expect(el.querySelector('li.latest')?.textContent).toContain('pop()');
  });
});
