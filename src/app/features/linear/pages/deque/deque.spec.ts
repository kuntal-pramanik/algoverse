import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DequePage } from './deque';

describe('DequePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('pushes to the front and back', async () => {
    const fixture = TestBed.createComponent(DequePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const before = fixture.componentInstance['store'].size();
    const front = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Push front'),
    ) as HTMLButtonElement;
    front.click();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(fixture.componentInstance['store'].size()).toBe(before + 2);
    expect(el.querySelector('array-cells')).toBeTruthy();
  });
});
