import { TestBed } from '@angular/core/testing';
import { POINT_PRESETS } from '../../../../data/mocks/geometry';
import { PointInput } from './point-input';

describe('PointInput', () => {
  it('emits typed points, presets and errors', async () => {
    const fixture = TestBed.createComponent(PointInput);
    fixture.componentRef.setInput('presets', POINT_PRESETS);
    fixture.componentRef.setInput('initial', '1,2 3,4');
    fixture.componentRef.setInput('error', 'Bad point');
    const applied: string[] = [];
    const presets: string[] = [];
    fixture.componentInstance.apply.subscribe((t) => applied.push(t));
    fixture.componentInstance.preset.subscribe((p) => presets.push(p));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input') as HTMLInputElement;
    expect(field.value).toBe('1,2 3,4');
    field.value = '5,5 9,9';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(applied).toEqual(['5,5 9,9']);
    (el.querySelectorAll('button')[0] as HTMLButtonElement).click();
    expect(presets).toEqual([POINT_PRESETS[0].id]);
    expect(el.textContent).toContain('Bad point');
  });
});
