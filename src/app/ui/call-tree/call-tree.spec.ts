import { TestBed } from '@angular/core/testing';
import { CallTracker } from '../../shared/player/calls';
import { CallTree, MAX_TREE_NODES } from './call-tree';

describe('CallTree', () => {
  async function render(build: (t: CallTracker) => void) {
    const t = new CallTracker();
    build(t);
    const fixture = TestBed.createComponent(CallTree);
    fixture.componentRef.setInput('calls', t.snapshot());
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the stack innermost first and draws the tree with statuses', async () => {
    const el = await render((t) => {
      t.enter('sort(0, 3)', '0–3');
      t.enter('sort(0, 1)', '0–1');
      t.exit('sorted');
      t.enter('sort(2, 3)', '2–3');
    });
    const stack = [...el.querySelectorAll('.stack li')].map((li) => li.textContent);
    expect(stack[0]).toContain('sort(2, 3)');
    expect(stack[0]).toContain('running');
    expect(stack[1]).toContain('waiting');
    expect(el.querySelectorAll('g.node').length).toBe(3);
    expect(el.querySelector('g.node.vs-active')?.textContent).toContain('2–3');
    expect(el.querySelector('g.node.vs-visited title')?.textContent).toContain('→ sorted');
    expect(el.querySelectorAll('line.edge.live').length).toBe(1);
  });

  it('pads the drawing evenly, so a tree that fits does not scroll', async () => {
    const el = await render((t) => {
      t.enter('f(2)', '2');
      t.enter('f(1)', '1');
      t.exit();
      t.enter('f(0)', '0');
      t.exit();
    });
    const svg = el.querySelector('svg')!;
    const xs = [...el.querySelectorAll('g.node')].map((g) =>
      Number(/translate\((\S+)/.exec(g.getAttribute('transform')!)![1]),
    );
    const width = Number(svg.getAttribute('width'));
    expect(width - Math.max(...xs)).toBe(Math.min(...xs));
    expect(parseFloat(svg.style.minWidth)).toBeLessThan(width);
  });

  it('summarises trees that are too big to draw', async () => {
    const el = await render((t) => {
      t.enter('root');
      for (let i = 0; i < MAX_TREE_NODES; i++) {
        t.enter(`c${i}`);
        t.exit();
      }
    });
    expect(el.querySelector('svg')).toBeNull();
    expect(el.textContent).toContain('too many to draw');
  });

  it('shows an empty state before the first call', async () => {
    const el = await render(() => undefined);
    expect(el.textContent).toContain('No calls running');
    expect(el.textContent).toContain('No calls yet');
  });
});
