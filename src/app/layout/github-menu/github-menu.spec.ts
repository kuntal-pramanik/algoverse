import { TestBed } from '@angular/core/testing';
import { GithubMenu } from './github-menu';

const REPO = 'https://github.com/kuntal-pramanik/algoverse';

describe('GithubMenu', () => {
  async function render() {
    const fixture = TestBed.createComponent(GithubMenu);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('button')!;
    const panel = () => el.querySelector<HTMLElement>('#github-panel');
    const click = async (target: HTMLElement) => {
      target.click();
      await fixture.whenStable();
    };
    return { fixture, el, trigger, panel, click };
  }

  it('opens and closes on click, not on hover', async () => {
    const { fixture, el, trigger, panel, click } = await render();
    el.dispatchEvent(new Event('pointerenter'));
    trigger.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(panel()).toBeNull();
    await click(trigger);
    expect(panel()).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    await click(trigger);
    expect(panel()).toBeNull();
    await click(trigger);
    await click(document.body);
    expect(panel()).toBeNull();
  });

  it('shows ways to take part, the contributors and the repository', async () => {
    const { trigger, panel, click } = await render();
    await click(trigger);
    const links = [...panel()!.querySelectorAll('a')];
    expect(links.map((a) => a.href)).toEqual([
      `${REPO}/fork`,
      `${REPO}/issues/new`,
      'https://github.com/kuntal-pramanik',
      'https://github.com/kuntalp-IAL',
      'https://github.com/JoyKumarSarkar',
      REPO,
    ]);
    expect(links.every((a) => a.target === '_blank' && a.rel.includes('noopener'))).toBe(true);
    expect(panel()!.textContent).toContain('Kuntal Pramanik');
    expect(panel()!.textContent).toContain('Joy Kumar Sarkar');
  });

  it('closes on Escape and gives the focus back to the button', async () => {
    const { fixture, el, trigger, panel, click } = await render();
    document.body.appendChild(el);
    await click(trigger);
    panel()!.querySelector('a')!.focus();
    panel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
