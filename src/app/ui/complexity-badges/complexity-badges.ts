import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Tooltip } from '../tooltip/tooltip';

export interface ComplexityItem {
  readonly label: string;
  readonly value: string;
}

/** Compact row of Big-O figures, coloured by growth class. */
@Component({
  selector: 'complexity-badges',
  imports: [Tooltip],
  templateUrl: './complexity-badges.html',
  styleUrl: './complexity-badges.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComplexityBadges {
  readonly items = input.required<readonly ComplexityItem[]>();

  private static readonly DESCRIPTIONS: Record<string, string> = {
    great: 'constant time – does not grow with n',
    good: 'logarithmic – grows very slowly',
    ok: 'linear / n log n – scales well',
    meh: 'polynomial – slows down for large inputs',
    bad: 'exponential / factorial – only tiny inputs are practical',
  };

  protected describe(item: ComplexityItem): string {
    const label = /^(best|average|worst)$/i.test(item.label) ? `${item.label} case` : item.label;
    return `${label}: ${item.value} – ${ComplexityBadges.DESCRIPTIONS[this.tone(item.value)]}`;
  }

  protected tone(value: string): string {
    const v = value.replace(/\s/g, '');
    if (/O\(1\)|α/.test(v)) return 'great';
    if (/log/.test(v) && !/n·|nlog|n\^|²/.test(v.replace('O(log', ''))) return 'good';
    if (/!|2ⁿ|2\^|9\^|\^m/.test(v)) return 'bad';
    if (/²|n\^1\.3|·W|·A|·m|V·E/.test(v)) return 'meh';
    return 'ok';
  }
}
