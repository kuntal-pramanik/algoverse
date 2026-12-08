import { TestBed } from '@angular/core/testing';
import { MathStore } from './math-store';

describe('MathStore', () => {
  let store: MathStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [MathStore] });
    store = TestBed.inject(MathStore);
  });

  afterEach(() => store.player.dispose());

  it('starts on the sieve with frames', () => {
    expect(store.topic()).toBe('sieve');
    expect(store.player.total()).toBeGreaterThan(10);
  });

  it('validates every topic input', () => {
    expect(store.setSieve(5)).toContain('between');
    expect(store.setSieve(50)).toBeNull();
    store.selectTopic('gcd');
    expect(store.setGcd(0, 4)).toContain('positive');
    expect(store.setGcd(48, 18)).toBeNull();
    store.selectTopic('fast-power');
    expect(store.setPower(2, 0, 10)).toContain('exponent');
    expect(store.setPower(2, 10, 1)).toContain('modulus');
    expect(store.setPower(2, 10, 1000)).toBeNull();
    store.selectTopic('bits');
    expect(store.setBits('and', 300, 1, 0, 8)).toContain('255');
    expect(store.setBits('shl', 3, 1, 9, 8)).toContain('k');
    expect(store.setBits('xor', 3, 5, 0, 8)).toBeNull();
    store.selectTopic('base-conversion');
    expect(store.setBase('129', 2, 10)).toContain('not a valid base-2');
    expect(store.setBase('FF', 16, 2)).toBeNull();
    store.player.last();
    expect(store.view().result).toContain('11111111');
  });
});
