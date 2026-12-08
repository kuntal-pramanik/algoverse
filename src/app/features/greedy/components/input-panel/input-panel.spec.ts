import { TestBed } from '@angular/core/testing';
import { InputPanel, InputSubmit } from './input-panel';

describe('InputPanel', () => {
  it('submits the edited text and number, and applies presets', async () => {
    const fixture = TestBed.createComponent(InputPanel);
    fixture.componentRef.setInput('label', 'Coins');
    fixture.componentRef.setInput('text', '1, 5');
    fixture.componentRef.setInput('numberLabel', 'Amount');
    fixture.componentRef.setInput('number', 7);
    fixture.componentRef.setInput('presets', [{ label: 'P', text: '3, 4', number: 6 }]);
    const sent: InputSubmit[] = [];
    fixture.componentInstance.run.subscribe((s) => sent.push(s));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input[aria-label="Coins"]') as HTMLInputElement;
    field.value = '1, 2';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(sent[0]).toEqual({ text: '1, 2', number: 7 });
    (el.querySelector('.preset') as HTMLButtonElement).click();
    expect(sent[1]).toEqual({ text: '3, 4', number: 6 });
  });

  it('shows the error message', async () => {
    const fixture = TestBed.createComponent(InputPanel);
    fixture.componentRef.setInput('label', 'X');
    fixture.componentRef.setInput('text', '');
    fixture.componentRef.setInput('error', 'Bad input');
    await fixture.whenStable();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent,
    ).toContain('Bad input');
  });
});
