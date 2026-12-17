import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { InputError } from '../../shared/input/parse';
import { graphPanel } from '../../ui/scene-view/scene';
import { PracticeScenario } from './practice';
import { PracticePage } from './practice-page';

/** Click the letters of a word in order. */
const SPELL: PracticeScenario = {
  kind: 'practice',
  topicId: 'x',
  answerBy: 'click',
  legend: [],
  fields: [{ id: 'word', label: 'Word', kind: 'text', default: 'AB' }],
  random: () => ({ word: 'CD' }),
  create: (v) => {
    const word = v['word'];
    if (word.length < 2) throw new InputError('Too short.');
    let at = 0;
    return {
      view: () => ({
        panels: [
          graphPanel(
            'letters',
            [...word].map((c, i) => ({
              id: c,
              x: i * 60,
              y: 0,
              label: c,
              state: i < at ? ('found' as const) : ('default' as const),
            })),
            [],
          ),
        ],
      }),
      question: () => (at < word.length ? `Letter ${at + 1}?` : null),
      solution: () => word[at],
      answer: (given) => {
        if (given !== word[at]) return { right: false, note: `${given} comes later.` };
        at++;
        return { right: true, note: 'Right.' };
      },
      summary: () => 'All letters found.',
    };
  },
};

describe('PracticePage', () => {
  async function render(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(PracticePage);
    fixture.componentRef.setInput('scenario', SPELL);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const letter = async (c: string) => {
      const node = [...el.querySelectorAll('g.node')].find(
        (n) => n.querySelector('.label')!.textContent!.trim() === c,
      )!;
      node.dispatchEvent(new MouseEvent('click'));
      await fixture.whenStable();
    };
    const button = async (text: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
      await fixture.whenStable();
    };
    return { el, letter, button };
  }

  it('nudges after a wrong click and moves on after a right one', async () => {
    const { el, letter } = await render();
    expect(el.querySelector('.q')?.textContent).toBe('Letter 1?');
    await letter('B');
    expect(el.querySelector('.nudge')?.textContent).toBe('B comes later.');
    await letter('A');
    expect(el.querySelector('.q')?.textContent).toBe('Letter 2?');
    expect(el.querySelector('.nudge')).toBeNull();
    await letter('B');
    expect(el.querySelector('.task')).toBeNull();
    expect(el.querySelector('.note')?.textContent).toContain('1 wrong try');
    expect(el.querySelector('player-controls')?.textContent).toContain('3 / 3');
  });

  it('shows an answer on request, restores a link and starts a new task', async () => {
    const { el, button } = await render({ word: 'XYZ' });
    expect(el.querySelectorAll('g.node').length).toBe(3);
    await button('Show me');
    expect(el.querySelector('.q')?.textContent).toBe('Letter 2?');
    await button('New task');
    expect(el.querySelectorAll('g.node').length).toBe(2);
    const input = el.querySelector('input.field') as HTMLInputElement;
    input.value = 'Q';
    input.dispatchEvent(new Event('input'));
    await button('Start over');
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Too short');
  });
});
