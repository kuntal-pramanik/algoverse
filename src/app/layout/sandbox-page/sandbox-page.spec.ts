import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { CodeRunner } from '../../core/services/code-runner';
import { InputError } from '../../shared/input/parse';
import { LabInput, executeLab } from '../../shared/sandbox/lab-exec';
import { SceneTracer, cellsPanel } from '../../ui/scene-view/scene';
import { SandboxScenario, endedEarly } from './sandbox';
import { SandboxPage } from './sandbox-page';

const ECHO: SandboxScenario = {
  kind: 'sandbox',
  topicId: 'x',
  legend: [],
  fields: [
    {
      id: 'task',
      label: 'Task',
      kind: 'choice',
      default: 'one',
      options: [
        { id: 'one', label: 'One' },
        { id: 'two', label: 'Two' },
      ],
    },
    { id: 'list', label: 'List', kind: 'text', default: '4 5' },
  ],
  starters: [
    { id: 'one', label: 'First', code: 'return peek(0);', values: { task: 'one' } },
    { id: 'two', label: 'Second', code: 'return peek(1);', values: { task: 'two' } },
  ],
  tools: [{ call: 'peek(i)', text: 'reads a value.' }],
  signature: () => 'function f(peek) {',
  random: () => ({ list: '7 8 9' }),
  prepare: (v) => {
    if (!v['list']) throw new InputError('Enter a list.');
    return { tool: 'search', params: ['peek'], values: {}, list: v['list'].split(' ').map(Number) };
  },
  frames: (v, r) => {
    const t = new SceneTracer(() => ({ panels: [cellsPanel('list', v['list'].split(' '))] }));
    t.snap('Goal: go.');
    return endedEarly(t, r) ?? t.finish(`returned ${r.returned}`);
  },
};

describe('SandboxPage', () => {
  async function render(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
        {
          provide: CodeRunner,
          useValue: {
            run: (code: string, input: LabInput) => Promise.resolve(executeLab(code, input, 50)),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SandboxPage);
    fixture.componentRef.setInput('scenario', ECHO);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const press = async (text: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
      await settle();
    };
    const last = async () => {
      el.querySelector<HTMLButtonElement>('[aria-label="Last step"]')!.click();
      await fixture.whenStable();
      return el.querySelector('.note')!.textContent!.trim();
    };
    const code = el.querySelector('textarea')!;
    const write = (text: string) => {
      code.value = text;
      code.dispatchEvent(new Event('input'));
    };
    return { el, press, last, write, code };
  }

  it('runs the starter and follows a change of task', async () => {
    const { press, last, code } = await render();
    expect(await last()).toBe('returned 4');
    await press('Two');
    expect(code.value).toBe('return peek(1);');
    expect(await last()).toBe('returned 5');
  });

  it('keeps the code of the learner, and shows what went wrong', async () => {
    const { el, press, last, write, code } = await render();
    write('return peek(9);');
    await press('Two');
    expect(code.value).toBe('return peek(9);');
    expect(el.querySelector('[role=alert]')?.textContent).toContain('outside 0 … 1');
    expect(await last()).toContain('Your code stopped');
    write('while (true) peek(0);');
    await press('Run');
    expect(await last()).toContain('never ends');
  });

  it('restores code and input from a link', async () => {
    const { last } = await render({ list: '1 2 3', code: 'return peek(2);' });
    expect(await last()).toBe('returned 3');
  });
});
