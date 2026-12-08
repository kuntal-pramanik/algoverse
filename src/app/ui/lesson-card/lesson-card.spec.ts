import { TestBed } from '@angular/core/testing';
import { LessonCard } from './lesson-card';

describe('LessonCard', () => {
  const lesson = {
    concept: 'Concept text',
    analogy: 'Like a thing',
    steps: ['first step', 'second step'],
    example: '[2, 1] → [1, 2]',
    whenToUse: ['small inputs'],
    pitfalls: ['slow'],
  };

  it('switches tabs and collapses', async () => {
    const fixture = TestBed.createComponent(LessonCard);
    fixture.componentRef.setInput('lesson', lesson);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Like a thing');
    (el.querySelectorAll('[role="tab"]')[1] as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.textContent).toContain('second step');
    (el.querySelector('.head') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
