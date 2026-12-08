import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BASE_PRESETS, GCD_PRESETS } from '../../../../data/mocks/math';
import { VisualizerTemplate } from '../../../../layout/visualizer-template/visualizer-template';
import { freshSeed, randomInt, seededRandom } from '../../../../shared/random/seeded-random';
import { LegendItem } from '../../../../shared/visual/visual-state';
import { ArrayCells } from '../../../../ui/array-cells/array-cells';
import { MatrixGrid } from '../../../../ui/matrix-grid/matrix-grid';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../ui/segmented-control/segmented-control';
import { Select, SelectOption } from '../../../../ui/select/select';
import { BIT_OPS, BitOp, MATH_LABELS, MATH_TOPICS, MathTopic } from '../../models/math';
import { MathStore } from '../../state/math-store';

const LEGENDS: Record<MathTopic, LegendItem[]> = {
  sieve: [
    { state: 'pivot', label: 'Current prime p' },
    { state: 'removed', label: 'Crossing out now' },
    { state: 'muted', label: 'Composite' },
    { state: 'found', label: 'Prime' },
  ],
  gcd: [
    { state: 'compare', label: 'Dividing' },
    { state: 'new', label: 'New remainder row' },
    { state: 'found', label: 'gcd' },
  ],
  'fast-power': [
    { state: 'frontier', label: '1-bit still to use' },
    { state: 'found', label: 'Bit = 1 → multiply' },
    { state: 'compare', label: 'Bit = 0 → skip' },
    { state: 'new', label: 'New table row' },
  ],
  bits: [
    { state: 'frontier', label: 'Bit is 1' },
    { state: 'compare', label: 'Column being combined' },
    { state: 'new', label: 'Result bit / new 0' },
    { state: 'swap', label: 'Lowest 1-bit' },
  ],
  'base-conversion': [
    { state: 'compare', label: 'Digit being expanded' },
    { state: 'new', label: 'New digit / row' },
    { state: 'found', label: 'Answer' },
  ],
};

const BASE_NAMES: Record<number, string> = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex' };

@Component({
  selector: 'math-page',
  imports: [VisualizerTemplate, ArrayCells, MatrixGrid, SegmentedControl, Select],
  providers: [MathStore],
  templateUrl: './math.html',
  styleUrl: './math.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MathPage {
  private readonly router = inject(Router);
  protected readonly store = inject(MathStore);

  /** Route param `:topic`. */
  readonly topic = input<string>('sieve');

  protected readonly options: SegmentOption<MathTopic>[] = MATH_TOPICS.map((id) => ({
    id,
    label: MATH_LABELS[id],
  }));
  protected readonly bitOps = BIT_OPS;
  protected readonly gcdPresets = GCD_PRESETS;
  protected readonly basePresets = BASE_PRESETS;
  protected readonly bases = Array.from({ length: 15 }, (_, i) => i + 2);
  protected readonly baseOptions: SelectOption<number>[] = this.bases.map((b) => ({
    value: b,
    label: `Base ${b}`,
    hint: BASE_NAMES[b],
  }));
  protected readonly widthOptions: SelectOption<number>[] = [
    { value: 8, label: '8 bits' },
    { value: 16, label: '16 bits' },
  ];
  protected readonly legends = LEGENDS;
  protected readonly error = signal('');

  // drafts (text so the learner can type freely)
  protected readonly d = {
    n: signal(String(this.store.sieveN())),
    a: signal(String(this.store.gcdA())),
    b: signal(String(this.store.gcdB())),
    pa: signal(String(this.store.powA())),
    pn: signal(String(this.store.powN())),
    pm: signal(String(this.store.powM())),
    op: signal<BitOp>(this.store.bitOp()),
    ba: signal(String(this.store.bitA())),
    bb: signal(String(this.store.bitB())),
    bk: signal(String(this.store.bitK())),
    bw: signal<8 | 16>(this.store.bitWidth()),
    value: signal(this.store.baseValue()),
    from: signal(this.store.baseFrom()),
    to: signal(this.store.baseTo()),
  };

  constructor() {
    effect(() => {
      const id = this.topic() as MathTopic;
      if (MATH_TOPICS.includes(id)) {
        this.store.selectTopic(id);
        this.error.set('');
      }
    });
  }

  protected choose(id: MathTopic): void {
    void this.router.navigate(['/math', id]);
  }

  protected bitNeeds(op: BitOp): 'b' | 'k' | 'none' {
    return BIT_OPS.find((o) => o.id === op)?.needs ?? 'none';
  }

  protected setOp(op: BitOp): void {
    this.d.op.set(op);
    this.apply();
  }

  protected apply(): void {
    const d = this.d;
    const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
    let err: string | null = null;
    switch (this.store.topic()) {
      case 'sieve':
        err = this.store.setSieve(num(d.n()));
        break;
      case 'gcd':
        err = this.store.setGcd(num(d.a()), num(d.b()));
        break;
      case 'fast-power':
        err = this.store.setPower(num(d.pa()), num(d.pn()), num(d.pm()));
        break;
      case 'bits':
        err = this.store.setBits(d.op(), num(d.ba()), num(d.bb()), num(d.bk()), d.bw());
        break;
      case 'base-conversion':
        err = this.store.setBase(d.value(), d.from(), d.to());
        break;
    }
    this.error.set(err ?? '');
  }

  protected gcdPreset(a: number, b: number): void {
    this.d.a.set(String(a));
    this.d.b.set(String(b));
    this.apply();
  }

  protected basePreset(value: string, from: number, to: number): void {
    this.d.value.set(value);
    this.d.from.set(from);
    this.d.to.set(to);
    this.apply();
  }

  protected swapBases(): void {
    const from = this.d.from();
    this.d.from.set(this.d.to());
    this.d.to.set(from);
  }

  protected randomBits(): void {
    const max = this.d.bw() === 8 ? 255 : 65535;
    const rand = seededRandom(freshSeed());
    this.d.ba.set(String(randomInt(rand, 0, max)));
    this.d.bb.set(String(randomInt(rand, 0, max)));
    this.apply();
  }
}
