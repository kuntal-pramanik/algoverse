import { FFT, showComplex } from './fft';
import { MOD_INVERSE } from './mod-inverse';

describe('math scenarios', () => {
  it('finds modular inverses exactly when they exist', () => {
    for (const m of [2, 7, 12, 43])
      for (let a = 1; a < 2 * m; a++) {
        let want: number | string = 'none';
        for (let x = 1; x < m; x++) if ((a * x) % m === 1) want = x;
        expect(MOD_INVERSE.run({ a: String(a), m: String(m) }).at(-1)!.vars!['inverse']).toBe(want);
      }
  });

  it('FFT equals the direct Fourier sum', () => {
    for (const x of [
      [1, 2, 3, 4, 4, 3, 2, 1],
      [5, -1],
      [0, 3, -2, 7],
    ]) {
      const want = x.map((_, f) => {
        let re = 0;
        let im = 0;
        x.forEach((y, t) => {
          re += y * Math.cos((-2 * Math.PI * f * t) / x.length);
          im += y * Math.sin((-2 * Math.PI * f * t) / x.length);
        });
        return showComplex({ re, im });
      });
      expect(FFT.run({ values: x.join() }).at(-1)!.vars!['result']).toBe(want.join(' '));
    }
    expect(() => FFT.run({ values: '1, 2, 3' })).toThrow(/2, 4, 8 or 16/);
  });

  it('writes complex numbers compactly', () => {
    expect(
      [
        { re: 1, im: 0 },
        { re: 0, im: -2 },
        { re: 1.25, im: 3 },
        { re: -1, im: -0.04 },
      ].map(showComplex),
    ).toEqual(['1', '−2i', '1.3+3i', '-1']);
  });
});
