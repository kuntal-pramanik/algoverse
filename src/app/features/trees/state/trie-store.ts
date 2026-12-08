import { Injectable, computed, inject } from '@angular/core';
import { TreeState, TrieModel } from '../models/tree';
import { TRIE_CODE, TrieEngine, WORD_PATTERN } from '../services/trie-engine';
import { TreeOpStore } from './op-store';

export const TRIE_MAX_WORDS = 16;

/** Trie page state. */
@Injectable()
export class TrieStore extends TreeOpStore<TrieModel> {
  private readonly engine: TrieEngine;
  readonly words = computed(() => this.engine.words(this.model()));

  constructor() {
    const engine = inject(TrieEngine);
    super(engine.seed(), TRIE_CODE.insert);
    this.engine = engine;
  }

  protected render(m: TrieModel): TreeState {
    return this.engine.view(m);
  }

  insert(text: string): boolean {
    const w = this.word(text);
    if (!w) return false;
    if (this.words().length >= TRIE_MAX_WORDS && !this.words().includes(w)) {
      return this.fail(`Up to ${TRIE_MAX_WORDS} words fit on screen – delete one first.`);
    }
    this.apply(this.engine.insert(this.model(), w));
    return true;
  }

  search(text: string): boolean {
    const w = this.word(text);
    if (!w) return false;
    this.apply(this.engine.search(this.model(), w));
    return true;
  }

  prefix(text: string): boolean {
    const w = this.word(text, 'prefix');
    if (!w) return false;
    this.apply(this.engine.prefix(this.model(), w));
    return true;
  }

  remove(text: string): boolean {
    const w = this.word(text);
    if (!w) return false;
    this.apply(this.engine.delete(this.model(), w));
    return true;
  }

  /** Replaces the trie with the user's own word list. */
  build(text: string): boolean {
    const words = text
      .toLowerCase()
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (!words.length)
      return this.fail('Type a few words separated by commas, e.g. car, cart, cat.');
    const bad = words.find((w) => !WORD_PATTERN.test(w));
    if (bad) return this.fail(`"${bad}" – use only letters a–z, up to 10 per word.`);
    if (words.length > TRIE_MAX_WORDS)
      return this.fail(`At most ${TRIE_MAX_WORDS} words fit on screen.`);
    this._model.set(this.engine.seed(words));
    this.clearError();
    this.player.load([]);
    return true;
  }

  reset(): void {
    this._model.set(this.engine.seed());
    this.clearError();
    this.player.load([]);
  }

  private word(text: string, label = 'word'): string | null {
    const w = text.trim().toLowerCase();
    if (!w) {
      this.fail(`Please type a ${label} first.`);
      return null;
    }
    if (!WORD_PATTERN.test(w)) {
      this.fail(`Use only letters a–z (1–10 characters) – "${text.trim()}" will not work.`);
      return null;
    }
    return w;
  }
}
