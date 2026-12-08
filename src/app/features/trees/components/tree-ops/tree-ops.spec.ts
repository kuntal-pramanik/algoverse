import { TestBed } from '@angular/core/testing';
import { OpEvent, TreeOps } from './tree-ops';

describe('TreeOps', () => {
  it('disables actions until required fields are filled and submits the primary action on Enter', async () => {
    const fixture = TestBed.createComponent(TreeOps);
    fixture.componentRef.setInput('fields', [{ key: 'v', label: 'Value' }]);
    fixture.componentRef.setInput('actions', [
      { id: 'insert', label: 'Insert', primary: true, needs: ['v'] },
      { id: 'min', label: 'Min' },
    ]);
    const events: OpEvent[] = [];
    fixture.componentInstance.act.subscribe((e) => events.push(e));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const [insert, min] = Array.from(el.querySelectorAll('button'));
    expect(insert.disabled).toBe(true);
    expect(min.disabled).toBe(false);
    min.click();
    expect(events[0].id).toBe('min');

    const field = el.querySelector('input')!;
    field.value = '42';
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(insert.disabled).toBe(false);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(events[1]).toEqual({ id: 'insert', values: { v: '42' } });
  });

  it('shows errors and initial values', async () => {
    const fixture = TestBed.createComponent(TreeOps);
    fixture.componentRef.setInput('fields', [{ key: 'v', label: 'Value', initial: '7' }]);
    fixture.componentRef.setInput('actions', [{ id: 'a', label: 'A' }]);
    fixture.componentRef.setInput('error', 'Bad input');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('input')!.value).toBe('7');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Bad input');
  });
});
