import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GraphColoringPage } from './graph-coloring';

describe('GraphColoringPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the preset graph and accepts a custom graph', async () => {
    const fixture = TestBed.createComponent(GraphColoringPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(7);

    const edges = el.querySelector('input[aria-label="Edges"]') as HTMLInputElement;
    edges.value = 'A-A';
    edges.dispatchEvent(new Event('input'));
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('connects a vertex to itself');

    edges.value = 'P-Q, Q-R';
    edges.dispatchEvent(new Event('input'));
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelectorAll('g.node').length).toBe(3);
    expect(el.textContent).toContain('custom graph');
  });
});
