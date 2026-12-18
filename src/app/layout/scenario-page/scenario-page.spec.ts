import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { InputError, parseInts } from '../../shared/input/parse';
import { SceneTracer, cellsPanel } from '../../ui/scene-view/scene';
import { AlgorithmScenario, StructureScenario } from './scenario';
import { ScenarioPage } from './scenario-page';
import { ScenarioStore } from './scenario-store';

const ALGO: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'x',
  legend: [],
  fields: [
    {
      id: 'mode',
      label: 'Mode',
      kind: 'choice',
      default: 'sum',
      options: [
        { id: 'sum', label: 'Sum' },
        { id: 'max', label: 'Max' },
      ],
    },
    { id: 'list', label: 'Numbers', kind: 'text', default: '1, 2' },
  ],
  examples: [{ label: 'Big', values: { list: '100, 200' } }],
  code: (v) => [v['mode']],
  random: () => ({ list: '7, 7' }),
  run: (v) => {
    const a = parseInts(v['list']);
    const t = new SceneTracer(() => ({ panels: [cellsPanel('a', a)] }));
    t.snap('start');
    const r = v['mode'] === 'max' ? Math.max(...a) : a.reduce((x, y) => x + y, 0);
    return t.finish(`result ${r}`, 0);
  },
};

const STACK: StructureScenario = {
  kind: 'structure',
  topicId: 'y',
  legend: [],
  fields: [{ id: 'cap', label: 'Capacity', kind: 'number', default: '3' }],
  ops: [
    { id: 'push', label: 'Push', needsValue: true },
    { id: 'peek', label: 'Peek', read: true },
  ],
  valueLabel: 'Value',
  valuePlaceholder: '5',
  code: { push: ['push'], peek: ['peek'] },
  initial: [
    ['push', '1'],
    ['push', '2'],
  ],
  randomValue: () => '9',
  create: (v) => {
    const items: number[] = [];
    const view = () => ({ panels: [cellsPanel('stack', items)] });
    return {
      view,
      op: (id, value) => {
        if (id === 'push') {
          if (items.length >= Number(v['cap'])) throw new InputError('full');
          items.push(...parseInts(value));
        }
        return [{ state: view(), note: id }];
      },
    };
  },
};

describe('ScenarioStore', () => {
  let store: ScenarioStore;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ScenarioStore] });
    store = TestBed.inject(ScenarioStore);
  });
  const lastNote = () => store.player.frames().at(-1)!.note;

  it('runs an algorithm and keeps the last good run on bad input', () => {
    store.load(ALGO);
    expect(lastNote()).toBe('result 3');
    store.setField('list', 'oops');
    expect(store.run()).toBe(false);
    expect(store.error()).toContain('oops');
    expect(lastNote()).toBe('result 3');
    expect(store.share()).toEqual({ mode: 'sum', list: '1, 2' });
    store.example({ list: '100, 200' });
    expect(store.error()).toBe('');
    expect(lastNote()).toBe('result 300');
    store.randomize();
    expect(lastNote()).toBe('result 14');
  });

  it('restores an algorithm and ignores unknown choices', () => {
    store.load(ALGO);
    store.restore({ mode: 'max', list: '4, 9' });
    expect(lastNote()).toBe('result 9');
    expect(store.code()).toEqual(['max']);
    store.restore({ mode: 'nope', list: '4, 9' });
    expect(lastNote()).toBe('result 13');
  });

  it('operates a structure, reports errors and replays it from its link', () => {
    store.load(STACK);
    const stack = () => JSON.stringify(store.view());
    store.operate('peek', '');
    store.operate('push', '5');
    expect(store.share()).toEqual({ cap: '3', ops: 'push:1;push:2;push:5' });
    expect(store.operate('push', '6')).toBe(false);
    expect(store.error()).toBe('full');
    expect(store.operate('push', ' ')).toBe(false);
    expect(store.operate('nope', '1')).toBe(false);
    const before = stack();
    const link = store.share();
    store.clear();
    expect(store.share()['ops']).toBe('clear');
    expect(stack()).not.toBe(before);
    store.restore(link);
    expect(stack()).toBe(before);
    store.restore({ ops: 'clear' });
    expect(store.log()).toEqual([]);
    store.restore({ ops: 'push:%;constructor:1;push:8' });
    expect(store.log()).toEqual([['push', '8']]);
  });
});

describe('ScenarioPage', () => {
  async function render(scenario: unknown, query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ScenarioPage);
    fixture.componentRef.setInput('scenario', scenario);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const click = async (text: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
      await fixture.whenStable();
    };
    const type = async (index: number, text: string) => {
      const box = el.querySelectorAll<HTMLInputElement>('form input')[index];
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { el, click, type };
  }

  it('shows the form, runs it and reports errors', async () => {
    const { el, click, type } = await render(ALGO, { list: '3, 4' });
    expect(el.querySelectorAll('array-cells .cell').length).toBe(2);
    await type(0, '1, 2, 3');
    await click('Run');
    expect(el.querySelectorAll('array-cells .cell').length).toBe(3);
    await type(0, 'x');
    await click('Run');
    expect(el.querySelector('[role=alert]')?.textContent).toContain('"x"');
    await click('Big');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('offers the operations of a structure', async () => {
    const { el, click, type } = await render(STACK);
    expect(el.querySelectorAll('array-cells .cell').length).toBe(2);
    await type(0, '7');
    await click('Push');
    expect(el.querySelectorAll('array-cells .cell').length).toBe(3);
    await click('Clear');
    expect(el.querySelectorAll('array-cells .cell').length).toBe(0);
    await click('Random value');
    expect(el.querySelector<HTMLInputElement>('form input')!.value).toBe('9');
  });
});
