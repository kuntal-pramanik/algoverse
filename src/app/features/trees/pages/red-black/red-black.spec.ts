import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RedBlackPage } from './red-black';

describe('RedBlackPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders red and black nodes', async () => {
    const fixture = TestBed.createComponent(RedBlackPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node.tint-black').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('g.node.tint-red').length).toBeGreaterThan(0);
  });
});
