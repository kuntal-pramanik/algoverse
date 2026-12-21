import { TestBed } from '@angular/core/testing';
import { GraphCanvas } from './graph-canvas';

describe('GraphCanvas', () => {
  it('renders nodes, edges and labels and emits clicks', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    fixture.componentRef.setInput('nodes', [
      { id: 'A', x: 0, y: 0, label: 'A' },
      { id: 'B', x: 120, y: 40, label: 'B', state: 'visited', sub: 'd=4' },
    ]);
    fixture.componentRef.setInput('edges', [
      { id: 'A-B', from: 'A', to: 'B', label: '4', directed: true },
    ]);
    fixture.componentRef.setInput('interactive', true);
    const clicks: unknown[] = [];
    fixture.componentInstance.nodeClick.subscribe((id) => clicks.push(id));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(2);
    expect(el.querySelectorAll('path.edge').length).toBe(1);
    expect(el.textContent).toContain('d=4');
    el.querySelectorAll('g.node')[1].dispatchEvent(new MouseEvent('click'));
    expect(clicks).toEqual(['B']);
  });

  it('draws a node with its own size smaller than the others', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    fixture.componentRef.setInput('nodes', [
      { id: 'S', x: 0, y: 0, label: 'S1' },
      { id: 'm', x: 60, y: 0, label: 'v', size: 9 },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const radii = [...el.querySelectorAll('circle.shape')].map((c) => c.getAttribute('r'));
    expect(radii).toEqual(['22', '9']);
    expect(el.querySelectorAll('g.node.small').length).toBe(1);
  });

  it('draws an arrow from a node to itself as a loop and makes room for it', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    fixture.componentRef.setInput('nodes', [{ id: 'A', x: 0, y: 0, label: 'A' }]);
    fixture.componentRef.setInput('edges', [
      { id: 'A-A', from: 'A', to: 'A', label: 'a', directed: true },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const path = el.querySelector('path.edge') as SVGPathElement;
    expect(path.style.d || path.getAttribute('d') || '').toContain('C');
    const top = Number(el.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[1]);
    expect(top).toBeLessThan(-60);
  });

  it('makes room for wide rectangular nodes', async () => {
    const viewWidth = async (width?: number) => {
      const fixture = TestBed.createComponent(GraphCanvas);
      fixture.componentRef.setInput('nodes', [
        { id: 'A', x: 0, y: 0, label: 'A', shape: 'rect', width },
        { id: 'B', x: 300, y: 0, label: 'B' },
      ]);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      return Number(el.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2]);
    };
    expect(await viewWidth(120)).toBeGreaterThan(await viewWidth());
  });

  it('zooms large drawings with the buttons and pans by dragging, without clicking a node', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    const nodes = Array.from({ length: 9 }, (_, i) => ({ id: i, x: i * 60, y: 0, label: `${i}` }));
    fixture.componentRef.setInput('nodes', nodes.slice(0, 3));
    fixture.componentRef.setInput('interactive', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.tools')).toBeNull();
    fixture.componentRef.setInput('nodes', nodes);
    await fixture.whenStable();
    const box = () =>
      el.querySelector('svg.canvas')!.getAttribute('viewBox')!.split(' ').map(Number);
    const [x, , w] = box();
    const button = (name: string) => el.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;
    button('Zoom in').click();
    await fixture.whenStable();
    expect(box()[2]).toBeCloseTo(w / 1.5);

    let clicked = 0;
    fixture.componentInstance.nodeClick.subscribe(() => clicked++);
    const svg = el.querySelector('svg.canvas')!;
    const send = (type: string, clientX: number) =>
      svg.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), {
          pointerId: 1,
          button: 0,
          clientX,
          clientY: 0,
        }),
      );
    const before = box()[0];
    send('pointerdown', 100);
    send('pointermove', 70);
    send('pointerup', 70);
    el.querySelector('g.node')!.dispatchEvent(new MouseEvent('click'));
    await fixture.whenStable();
    expect(box()[0]).toBeCloseTo(before + 30);
    expect(clicked).toBe(0);
    button('Fit to screen').click();
    await fixture.whenStable();
    expect([box()[0], box()[2]]).toEqual([x, w]);
  });

  it('scrolls to the highlighted node where the drawing is wider than the screen', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    const at = (state?: 'active') => [
      { id: 1, x: 0, y: 0, label: 'a' },
      { id: 2, x: 600, y: 50, label: 'b', state },
    ];
    fixture.componentRef.setInput('nodes', at());
    await fixture.whenStable();
    const pane = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.pane')!;
    const scrolls: number[] = [];
    Object.defineProperties(pane, {
      scrollWidth: { value: 700 },
      clientWidth: { value: 300 },
      scrollTo: { value: (o: ScrollToOptions) => scrolls.push(o.left!) },
    });
    fixture.componentRef.setInput('nodes', at('active'));
    await fixture.whenStable();
    expect(scrolls.length).toBe(1);
    expect(scrolls[0]).toBeGreaterThan(400);
  });

  it('shows a minimap while zoomed in and zooms with + / − / 0', async () => {
    const fixture = TestBed.createComponent(GraphCanvas);
    const nodes = Array.from({ length: 9 }, (_, i) => ({ id: i, x: i * 60, y: 0, label: `${i}` }));
    fixture.componentRef.setInput('nodes', nodes);
    fixture.componentRef.setInput('edges', [{ id: 'a', from: 0, to: 8 }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg.canvas')!;
    const key = (k: string) => svg.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    expect(el.querySelector('.minimap')).toBeNull();
    key('+');
    await fixture.whenStable();
    const mini = el.querySelector('.minimap')!;
    expect(mini.querySelectorAll('circle').length).toBe(9);
    expect(mini.querySelectorAll('line').length).toBe(1);
    const lens = mini.querySelector('.lens')!;
    expect(Number(lens.getAttribute('width'))).toBeLessThan(
      Number(mini.getAttribute('viewBox')!.split(' ')[2]),
    );
    key('0');
    await fixture.whenStable();
    expect(el.querySelector('.minimap')).toBeNull();
  });
});
