import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BLOOM_DEFAULTS } from '../../services/bloom-engine';
import { BloomFilterPage } from './bloom-filter';

describe('BloomFilterPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders m bit cells and checks membership', async () => {
    const fixture = TestBed.createComponent(BloomFilterPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('array-cells .cell').length).toBe(BLOOM_DEFAULTS.m);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toMatch(/"cow": (definitely not|probably)/);
  });
});
