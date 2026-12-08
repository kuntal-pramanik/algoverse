import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AvlPage } from './avl';

describe('AvlPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows heights and balance factors', async () => {
    const fixture = TestBed.createComponent(AvlPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(8);
    expect(el.textContent).toContain('bf');
  });
});
