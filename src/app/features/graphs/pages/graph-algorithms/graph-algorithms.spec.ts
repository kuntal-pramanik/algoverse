import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router, provideRouter } from '@angular/router';
import { GraphAlgorithmsPage } from './graph-algorithms';

describe('GraphAlgorithmsPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the routed algorithm on its default graph', async () => {
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    fixture.componentRef.setInput('algo', 'dijkstra');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('graph-canvas g.node').length).toBe(8);
    expect(el.querySelectorAll('graph-canvas path.edge').length).toBe(13);
    expect(el.textContent).toContain('Goal: the cheapest total weight');
    expect(el.textContent).toContain('pq.extractMin');
  });

  it('navigates when another algorithm is chosen', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    await fixture.whenStable();
    const radios = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[role="radio"]',
    );
    radios[2].click();
    expect(nav).toHaveBeenCalledWith(['/graphs', 'dijkstra']);
  });

  it('builds a custom graph from the editor', async () => {
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const area = el.querySelector('textarea')!;
    area.value = 'P-Q 2, Q-R 3';
    area.dispatchEvent(new Event('input'));
    el.querySelector('graph-editor form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelectorAll('graph-canvas g.node').length).toBe(3);
    expect(el.textContent).toContain('Your graph');
  });

  it('shows the distance matrix for Floyd-Warshall and flow labels for max-flow', async () => {
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    fixture.componentRef.setInput('algo', 'floyd-warshall');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('matrix-grid .cell').length).toBe(25);

    fixture.componentRef.setInput('algo', 'max-flow');
    await fixture.whenStable();
    expect(el.querySelector('matrix-grid')).toBeNull();
    expect(el.textContent).toContain('0/16');
    expect(el.textContent).toContain('Sink');
  });

  it('shows the negative-edge counterexample for Dijkstra only', async () => {
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    fixture.componentRef.setInput('algo', 'dijkstra');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('counterexample-card button')!.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('graph-canvas g.node').length).toBe(4);
    fixture.componentRef.setInput('algo', 'bfs');
    await fixture.whenStable();
    expect(el.querySelector('counterexample-card')).toBeNull();
  });

  it('switches to the drawing board and opens a shared graph from the address', async () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        snapshot: { queryParamMap: convertToParamMap({ edges: 'P-Q, Q-R', start: 'Q' }) },
      },
    });
    const fixture = TestBed.createComponent(GraphAlgorithmsPage);
    fixture.componentRef.setInput('algo', 'bfs');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('graph-canvas g.node').length).toBe(3);
    const draw = [...el.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
      (b) => b.textContent?.trim() === 'Draw',
    )!;
    draw.click();
    await fixture.whenStable();
    expect(el.querySelector('graph-builder svg.board')).toBeTruthy();
    expect(el.querySelectorAll('graph-builder g.node').length).toBe(3);
  });
});
