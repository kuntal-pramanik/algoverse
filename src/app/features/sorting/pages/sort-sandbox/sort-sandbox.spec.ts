import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { executeSandbox } from '../../services/sandbox-exec';
import { SandboxRunner } from '../../services/sandbox-runner';
import { SortSandboxPage } from './sort-sandbox';

const inlineRunner = {
  supported: true,
  run: (code: string, values: readonly number[]) =>
    Promise.resolve(executeSandbox(code, values, 3000)),
};

describe('SortSandboxPage', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SandboxRunner, useValue: inlineRunner }],
    }),
  );

  async function settle(fixture: { whenStable(): Promise<unknown> }) {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }

  it('runs the starting example and shows the editor and bars', async () => {
    const fixture = TestBed.createComponent(SortSandboxPage);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect((el.querySelector('textarea#sandbox-code') as HTMLTextAreaElement).value).toContain(
      'Bubble sort',
    );
    expect(el.textContent).toContain('function sort(n, compare, swap) {');
    expect(el.querySelectorAll('bar-chart .slot').length).toBe(10);
    expect(el.querySelector('player-controls')?.textContent).toMatch(/\d+ \/ \d{2,}/);
  });

  it('shows the error when the code breaks', async () => {
    const fixture = TestBed.createComponent(SortSandboxPage);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const area = el.querySelector('textarea#sandbox-code') as HTMLTextAreaElement;
    area.value = 'swap(-1, 0);';
    area.dispatchEvent(new Event('input'));
    area.form!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('RangeError');
  });

  it('opens the numbers and code of a shared link', async () => {
    const fixture = TestBed.createComponent(SortSandboxPage);
    fixture.componentRef.setInput('values', '9,4,7');
    fixture.componentRef.setInput('code', 'swap(0, 2);');
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect((el.querySelector('textarea#sandbox-code') as HTMLTextAreaElement).value).toBe(
      'swap(0, 2);',
    );
    expect(el.querySelectorAll('bar-chart .slot').length).toBe(3);
  });
});
