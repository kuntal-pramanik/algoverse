import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface OpField {
  readonly key: string;
  readonly label: string;
  readonly placeholder?: string;
  /** Pre-filled value so the page works with one click. */
  readonly initial?: string;
  readonly mono?: boolean;
  readonly wide?: boolean;
}

export interface OpAction {
  readonly id: string;
  readonly label: string;
  readonly primary?: boolean;
  /** Field keys that must be non-empty for the button to be enabled. */
  readonly needs?: readonly string[];
  readonly title?: string;
}

export interface OpEvent {
  readonly id: string;
  readonly values: Readonly<Record<string, string>>;
}

/** Compact operations form: labelled inputs + action buttons, Enter runs the primary action. */
@Component({
  selector: 'tree-ops',
  templateUrl: './tree-ops.html',
  styleUrl: './tree-ops.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeOps {
  readonly heading = input('');
  readonly fields = input<readonly OpField[]>([]);
  readonly actions = input.required<readonly OpAction[]>();
  readonly error = input('');
  readonly hint = input('');
  readonly act = output<OpEvent>();

  private readonly edits = signal<Record<string, string>>({});
  protected readonly values = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const f of this.fields()) out[f.key] = this.edits()[f.key] ?? f.initial ?? '';
    return out;
  });
  private readonly primary = computed(
    () => this.actions().find((a) => a.primary) ?? this.actions()[0],
  );

  protected enabled(a: OpAction): boolean {
    const v = this.values();
    return (a.needs ?? []).every((k) => (v[k] ?? '').trim() !== '');
  }

  protected set(key: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.edits.update((e) => ({ ...e, [key]: value }));
  }

  protected run(a: OpAction): void {
    if (this.enabled(a)) this.act.emit({ id: a.id, values: this.values() });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const p = this.primary();
    if (p) this.run(p);
  }
}
