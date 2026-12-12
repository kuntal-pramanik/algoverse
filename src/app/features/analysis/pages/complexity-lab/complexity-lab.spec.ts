import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComplexityLabPage } from './complexity-lab';

describe('ComplexityLabPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  async function create() {
    const fixture = TestBed.createComponent(ComplexityLabPage);
    await fixture.whenStable();
    return fixture;
  }

  it('renders the algorithm toggles and the chart', async () => {
    const fixture = await create();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('button.algo').length).toBe(6);
    expect(el.querySelectorAll('button.algo[aria-pressed="true"]').length).toBe(4);
    expect(el.querySelector('growth-chart svg')).toBeTruthy();
  });

  it('adds an algorithm when its toggle is clicked', async () => {
    const fixture = await create();
    const el = fixture.nativeElement as HTMLElement;
    const heap = [...el.querySelectorAll<HTMLButtonElement>('button.algo')].find((b) =>
      b.textContent?.includes('Heap'),
    )!;
    heap.click();
    await fixture.whenStable();
    expect(heap.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows measured growth and the results table once played', async () => {
    const fixture = await create();
    const page = fixture.componentInstance as unknown as {
      store: { player: { last(): void } };
    };
    page.store.player.last();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.results tbody tr').length).toBe(7);
    expect(el.textContent).toContain('measured');
    expect(el.textContent).toContain('O(n²)');
  });

  it('shows an inline error for invalid sizes', async () => {
    const fixture = await create();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('input[aria-label="Custom input sizes"]')!;
    input.value = '5, x';
    input.dispatchEvent(new Event('input'));
    input.form!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('"x"');
  });
});
