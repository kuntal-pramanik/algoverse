import { TestBed } from '@angular/core/testing';
import { DP_DEFAULT_INPUT } from '../../../../data/mocks/dp';
import { DpInput } from '../../models/dp';
import { DpInputForm } from './dp-input';

describe('DpInputForm', () => {
  async function setup(algorithm: string) {
    const fixture = TestBed.createComponent(DpInputForm);
    fixture.componentRef.setInput('algorithm', algorithm);
    fixture.componentRef.setInput('value', DP_DEFAULT_INPUT);
    const emitted: DpInput[] = [];
    fixture.componentInstance.apply.subscribe((v) => emitted.push(v));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const type = (label: string, v: string) => {
      const f = el.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
      f.value = v;
      f.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    return { el, emitted, type, submit };
  }

  it('validates knapsack items', async () => {
    const { el, emitted, type, submit } = await setup('knapsack');
    type('Values', '1, 2');
    await submit();
    expect(emitted.length).toBe(0);
    expect(el.textContent).toContain('every item needs both');
    type('Weights', '2, 3');
    await submit();
    expect(emitted[0].weights).toEqual([2, 3]);
  });

  it('rejects bad words and out-of-range n', async () => {
    const lcs = await setup('lcs');
    lcs.type('First word', 'hi there');
    await lcs.submit();
    expect(lcs.el.textContent).toContain('only contain letters');
    const fib = await setup('fibonacci');
    fib.type('n', '99');
    await fib.submit();
    expect(fib.emitted.length).toBe(0);
    fib.type('n', '8');
    await fib.submit();
    expect(fib.emitted[0].n).toBe(8);
  });

  it('validates the new problems', async () => {
    const mcm = await setup('matrix-chain');
    mcm.type('Dimensions', '10, 20');
    await mcm.submit();
    expect(mcm.el.textContent).toContain('at least 3 dimensions');
    mcm.type('Dimensions', '10, 20, 30');
    await mcm.submit();
    expect(mcm.emitted[0].dims).toEqual([10, 20, 30]);

    const grid = await setup('min-path-sum');
    grid.type('Cost grid', '1 2; 3');
    await grid.submit();
    expect(grid.el.textContent).toContain('same number of cells');
    grid.type('Cost grid', '1 2; 3 4');
    await grid.submit();
    expect(grid.emitted[0].grid).toEqual([
      [1, 2],
      [3, 4],
    ]);

    const wb = await setup('word-break');
    wb.type('Text', 'apple pen');
    await wb.submit();
    expect(wb.el.textContent).toContain('no spaces');
    wb.type('Text', 'applepen');
    wb.type('Dictionary', 'apple, pen');
    await wb.submit();
    expect(wb.emitted[0].dict).toEqual(['apple', 'pen']);

    const ss = await setup('subset-sum');
    ss.type('Target', '99');
    await ss.submit();
    expect(ss.el.textContent).toContain('Target must be');
  });
});
