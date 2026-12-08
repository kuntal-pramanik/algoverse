import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';

export interface LessonView {
  readonly concept: string;
  readonly analogy: string;
  readonly steps: readonly string[];
  readonly example: string;
  readonly whenToUse: readonly string[];
  readonly pitfalls: readonly string[];
}

type LessonTab = 'concept' | 'steps' | 'usage';

/** Collapsible "Learn" card: concept & analogy, step-by-step, when to use & pitfalls. */
@Component({
  selector: 'lesson-card',
  templateUrl: './lesson-card.html',
  styleUrl: './lesson-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonCard {
  readonly lesson = input.required<LessonView>();
  readonly title = input('Learn the idea first');
  readonly open = model(true);

  protected readonly tab = signal<LessonTab>('concept');
  protected readonly tabs: { id: LessonTab; label: string }[] = [
    { id: 'concept', label: 'Concept' },
    { id: 'steps', label: 'How it works' },
    { id: 'usage', label: 'When to use' },
  ];
}
