import { TestBed } from '@angular/core/testing';
import { PredictCard } from './predict-card';

describe('PredictCard', () => {
  async function render(chosen?: number) {
    const fixture = TestBed.createComponent(PredictCard);
    fixture.componentRef.setInput('options', ['swap them', 'move on', 'stop']);
    fixture.componentRef.setInput('answer', 1);
    fixture.componentRef.setInput('chosen', chosen);
    await fixture.whenStable();
    return fixture;
  }

  it('emits the chosen option', async () => {
    const fixture = await render();
    const picked: number[] = [];
    fixture.componentInstance.choose.subscribe((i) => picked.push(i));
    const opts = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.opt');
    expect(opts.length).toBe(3);
    opts[2].click();
    expect(picked).toEqual([2]);
  });

  it('reveals right and wrong answers and offers to continue', async () => {
    const fixture = await render(0);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.opt.is-answer')?.textContent).toContain('move on');
    expect(el.querySelector('.opt.is-wrong')?.textContent).toContain('swap them');
    expect(el.querySelector('.verdict')?.textContent).toContain('Not quite');
    let continued = false;
    fixture.componentInstance.proceed.subscribe(() => (continued = true));
    el.querySelector<HTMLButtonElement>('.foot .btn')!.click();
    expect(continued).toBe(true);
  });

  it('confirms a correct answer', async () => {
    const fixture = await render(1);
    expect((fixture.nativeElement as HTMLElement).querySelector('.verdict')?.textContent).toContain(
      'Correct',
    );
  });
});
