import { TestBed } from '@angular/core/testing';
import { SpeechService, spokenText } from './speech';

interface FakeUtterance {
  text: string;
  rate: number;
  onend?: () => void;
  onerror?: () => void;
}

describe('SpeechService', () => {
  const g = globalThis as unknown as {
    speechSynthesis?: unknown;
    SpeechSynthesisUtterance?: unknown;
  };
  const original = { synth: g.speechSynthesis, utterance: g.SpeechSynthesisUtterance };
  let spoken: FakeUtterance[];
  let cancel: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    spoken = [];
    cancel = vi.fn();
    g.speechSynthesis = { speak: (u: FakeUtterance) => spoken.push(u), cancel };
    g.SpeechSynthesisUtterance = class {
      rate = 1;
      constructor(public text: string) {}
    };
  });

  afterEach(() => {
    g.speechSynthesis = original.synth;
    g.SpeechSynthesisUtterance = original.utterance;
    TestBed.resetTestingModule();
  });

  it('turns symbols into words', () => {
    expect(spokenText('dist[A] + w = 7 ≤ ∞ → update')).toBe(
      'dist[A] + w = 7 at most infinity gives update',
    );
    expect(spokenText('mid = ⌊(0 + 9) / 2⌋ = 4')).toBe('mid = (0 + 9) / 2 = 4');
  });

  it('reads notes only while enabled, one at a time', () => {
    const speech = TestBed.inject(SpeechService);
    speech.say('ignored');
    expect(spoken.length).toBe(0);

    speech.setEnabled(true);
    speech.say('first', 4);
    expect(spoken[0].text).toBe('first');
    expect(spoken[0].rate).toBe(2);
    expect(speech.speaking()).toBe(true);

    speech.say('second');
    expect(cancel).toHaveBeenCalled();
    spoken[0].onend?.(); // the cancelled one ends late: the second is still being read
    expect(speech.speaking()).toBe(true);
    spoken[1].onend?.();
    expect(speech.speaking()).toBe(false);

    speech.setEnabled(false);
    expect(speech.enabled()).toBe(false);
  });

  it('stays off without speech synthesis', () => {
    g.speechSynthesis = undefined;
    const speech = TestBed.inject(SpeechService);
    speech.setEnabled(true);
    expect(speech.enabled()).toBe(false);
    expect(() => speech.say('x')).not.toThrow();
  });
});
