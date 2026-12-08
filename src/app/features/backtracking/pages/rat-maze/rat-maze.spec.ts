import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RatMazePage } from './rat-maze';

describe('RatMazePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the maze, toggles walls and validates the random size', async () => {
    const fixture = TestBed.createComponent(RatMazePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(25);
    const walls = () => el.querySelectorAll('matrix-grid .vs-wall').length;
    const before = walls();
    el.querySelectorAll('matrix-grid .cell')[1].dispatchEvent(new Event('pointerdown'));
    await fixture.whenStable();
    expect(walls()).toBe(before - 1);

    const size = el.querySelector('input[aria-label="Maze size"]') as HTMLInputElement;
    size.value = '20';
    size.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('from 4 to 8');
  });
});
