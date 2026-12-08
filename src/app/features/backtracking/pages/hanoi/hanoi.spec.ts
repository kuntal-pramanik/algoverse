import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HanoiPage } from './hanoi';

describe('HanoiPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders disks and the call stack', async () => {
    const fixture = TestBed.createComponent(HanoiPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.disk').length).toBe(3);
    expect(el.textContent).toContain('Call stack');
    expect(el.textContent).toContain('/ 7');
  });
});
