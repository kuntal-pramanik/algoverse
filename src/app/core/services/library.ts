import { Injectable, computed, signal } from '@angular/core';
import { readStored, store } from './storage';

const KEY = 'dsa-library';
export const MAX_SAVES = 60;
export const MAX_NOTE = 4000;

/** An input the learner wants to come back to. `query` is the part after "?" of its link. */
export interface SavedInput {
  readonly id: number;
  readonly topicId: string;
  readonly name: string;
  readonly query: string;
}
interface LibraryData {
  readonly favourites: readonly string[];
  readonly notes: Readonly<Record<string, string>>;
  readonly saves: readonly SavedInput[];
}
const EMPTY: LibraryData = { favourites: [], notes: {}, saves: [] };

/** Favourites, notes and saved inputs of the learner. Kept in this browser only. */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly data = signal<LibraryData>(EMPTY);

  /** Favourite topic ids, newest first. */
  readonly favourites = computed(() => this.data().favourites);
  readonly saves = computed(() => this.data().saves);

  /** Loads the stored data – call once in the browser. */
  init(): void {
    try {
      const raw = JSON.parse(readStored(KEY) ?? '{}') as Partial<LibraryData> | null;
      this.data.set({
        favourites: Array.isArray(raw?.favourites) ? raw.favourites.filter(isText) : [],
        notes:
          raw?.notes && typeof raw.notes === 'object'
            ? Object.fromEntries(Object.entries(raw.notes).filter(([, v]) => isText(v)))
            : {},
        saves: Array.isArray(raw?.saves)
          ? raw.saves.filter((s) => isText(s?.topicId) && isText(s.name) && isText(s.query))
          : [],
      });
    } catch {
      this.data.set(EMPTY);
    }
  }

  isFavourite(topicId: string): boolean {
    return this.data().favourites.includes(topicId);
  }

  toggleFavourite(topicId: string): boolean {
    const on = !this.isFavourite(topicId);
    this.change((d) => ({
      ...d,
      favourites: [...(on ? [topicId] : []), ...d.favourites.filter((t) => t !== topicId)],
    }));
    return on;
  }

  note(topicId: string): string {
    return this.data().notes[topicId] ?? '';
  }

  setNote(topicId: string, text: string): void {
    this.change((d) => {
      const { [topicId]: _, ...notes } = d.notes;
      const clean = text.slice(0, MAX_NOTE);
      return { ...d, notes: clean.trim() ? { ...notes, [topicId]: clean } : notes };
    });
  }

  savesOf(topicId: string): SavedInput[] {
    return this.data().saves.filter((s) => s.topicId === topicId);
  }

  save(topicId: string, name: string, query: string): void {
    this.change((d) => ({
      ...d,
      saves: [
        {
          id: Math.max(0, ...d.saves.map((s) => s.id)) + 1,
          topicId,
          name: name.trim().slice(0, 60) || 'Saved input',
          query,
        },
        ...d.saves,
      ].slice(0, MAX_SAVES),
    }));
  }

  removeSave(id: number): void {
    this.change((d) => ({ ...d, saves: d.saves.filter((s) => s.id !== id) }));
  }

  private change(next: (d: LibraryData) => LibraryData): void {
    this.data.update(next);
    store(KEY, JSON.stringify(this.data()));
  }
}

const isText = (v: unknown): v is string => typeof v === 'string';
