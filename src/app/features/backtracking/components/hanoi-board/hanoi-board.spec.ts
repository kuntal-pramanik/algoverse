import { TestBed } from '@angular/core/testing';
import { HanoiBoard } from './hanoi-board';

describe('HanoiBoard', () => {
  it('renders one group per disk and marks the moving disk', async () => {
    const fixture = TestBed.createComponent(HanoiBoard);
    fixture.componentRef.setInput('disks', 3);
    fixture.componentRef.setInput('state', {
      pegs: [[3], [2], [1]],
      stack: [],
      moves: 2,
      moving: { disk: 1, from: 0, to: 2 },
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.disk').length).toBe(3);
    expect(el.querySelector('g.disk.moving')?.textContent).toContain('1');
  });
});
