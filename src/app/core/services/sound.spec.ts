import { TestBed } from '@angular/core/testing';
import { SoundService } from './sound';

describe('SoundService', () => {
  const g = globalThis as unknown as { AudioContext?: unknown };
  const original = g.AudioContext;

  afterEach(() => {
    g.AudioContext = original;
    TestBed.resetTestingModule();
  });

  it('stays off when Web Audio is not available', () => {
    g.AudioContext = undefined;
    const sound = TestBed.inject(SoundService);
    expect(sound.supported).toBe(false);
    sound.setEnabled(true);
    expect(sound.enabled()).toBe(false);
    expect(() => sound.tone(440)).not.toThrow();
  });

  it('plays a short tone through an oscillator when enabled', () => {
    const started: number[] = [];
    const param = () => ({
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    });
    class FakeContext {
      currentTime = 1;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      createOscillator() {
        const node = {
          type: '',
          frequency: param(),
          connect: (n: unknown) => n,
          start: (t: number) => started.push(t),
          stop: vi.fn(),
        };
        return node;
      }
      createGain() {
        return { gain: param(), connect: (n: unknown) => n };
      }
    }
    g.AudioContext = FakeContext;
    const sound = TestBed.inject(SoundService);
    sound.tone(440); // off: silent
    expect(started).toEqual([]);
    sound.setEnabled(true);
    expect(sound.enabled()).toBe(true);
    sound.tone(440, 80);
    expect(started).toEqual([1]);
  });
});
