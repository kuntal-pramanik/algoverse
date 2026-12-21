import { Injectable, computed, signal } from '@angular/core';
import { readStored, store } from './storage';

const KEY = 'dsa-library';
export const MAX_SAVES = 60;
export const MAX_NOTE = 4000;
/** Bookmarks of one run, runs with bookmarks, and the length of a bookmark's note. */
export const MAX_MARKS = 30;
export const MAX_MARKED_RUNS = 100;
export const MAX_MARK_TEXT = 140;

/** A step of a run the learner pinned, with an optional note. `step` counts from 1. */
export interface Bookmark {
  readonly step: number;
  readonly text: string;
}

/**
 * Identifies one run: the topic plus the input that produced it (the share parameters, in a fixed
 * order). Bookmarks belong to a run, because step 12 of another input is a different moment.
 */
export function runKey(
  topicId: string,
  share: Readonly<Record<string, string | number | null | undefined>>,
): string {
  const params = new URLSearchParams();
  for (const k of Object.keys(share).sort()) {
    const v = share[k];
    if (v !== null && v !== undefined && v !== '') params.set(k, String(v));
  }
  const q = params.toString();
  return q ? `${topicId}?${q}` : topicId;
}

const cleanText = (t: string) => t.replace(/[|~\n]/g, ' ').slice(0, MAX_MARK_TEXT);

/** Bookmarks as the `marks` parameter of a link: `12~pivot moves|30~done`. */
export function encodeMarks(marks: readonly Bookmark[]): string {
  return marks
    .map((m) => (m.text.trim() ? `${m.step}~${cleanText(m.text)}` : `${m.step}`))
    .join('|');
}

/** Reads the `marks` parameter of a link; anything malformed is skipped. */
export function decodeMarks(raw: string | null | undefined): Bookmark[] {
  if (!raw) return [];
  const out = new Map<number, Bookmark>();
  for (const part of raw.split('|')) {
    const at = part.indexOf('~');
    const step = Number(at < 0 ? part : part.slice(0, at));
    if (!Number.isInteger(step) || step < 1 || out.size >= MAX_MARKS) continue;
    out.set(step, { step, text: at < 0 ? '' : cleanText(part.slice(at + 1)) });
  }
  return sortMarks([...out.values()]);
}

const sortMarks = (m: readonly Bookmark[]) => [...m].sort((a, b) => a.step - b.step);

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
  /** Bookmarks by {@link runKey}. */
  readonly marks: Readonly<Record<string, readonly Bookmark[]>>;
}
const EMPTY: LibraryData = { favourites: [], notes: {}, saves: [], marks: {} };

/** Favourites, notes, saved inputs and bookmarks of the learner. Kept in this browser only. */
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
        marks:
          raw?.marks && typeof raw.marks === 'object'
            ? Object.fromEntries(
                Object.entries(raw.marks)
                  .filter(([, v]) => Array.isArray(v))
                  .map(([k, v]) => [
                    k,
                    (v as unknown[])
                      .filter(isMark)
                      .slice(0, MAX_MARKS)
                      .map((m) => ({ step: m.step, text: cleanText(m.text) })),
                  ])
                  .filter(([, v]) => v.length > 0),
              )
            : {},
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

  /** Bookmarks of a run, by step. */
  bookmarks(run: string): readonly Bookmark[] {
    return this.data().marks[run] ?? [];
  }

  /** Adds a bookmark, or changes the note of the one already on that step. */
  setBookmark(run: string, step: number, text: string): boolean {
    const list = this.bookmarks(run);
    const known = list.some((m) => m.step === step);
    if (!known && list.length >= MAX_MARKS) return false;
    const mark = { step, text: cleanText(text) };
    this.putMarks(run, known ? list.map((m) => (m.step === step ? mark : m)) : [...list, mark]);
    return true;
  }

  removeBookmark(run: string, step: number): void {
    this.putMarks(
      run,
      this.bookmarks(run).filter((m) => m.step !== step),
    );
  }

  /** Adds bookmarks from a shared link; a step that is already marked keeps the learner's note. */
  importBookmarks(run: string, marks: readonly Bookmark[]): void {
    const list = this.bookmarks(run);
    const fresh = marks.filter((m) => !list.some((k) => k.step === m.step));
    if (fresh.length) this.putMarks(run, [...list, ...fresh].slice(0, MAX_MARKS));
  }

  private putMarks(run: string, list: readonly Bookmark[]): void {
    this.change((d) => {
      const { [run]: _, ...rest } = d.marks;
      if (!list.length) return { ...d, marks: rest };
      // the run touched last goes last, so the oldest runs are the ones dropped
      const keys = Object.keys(rest);
      const kept = keys.slice(Math.max(0, keys.length - MAX_MARKED_RUNS + 1));
      return {
        ...d,
        marks: {
          ...Object.fromEntries(kept.map((k) => [k, rest[k]])),
          [run]: sortMarks(list),
        },
      };
    });
  }

  private change(next: (d: LibraryData) => LibraryData): void {
    this.data.update(next);
    store(KEY, JSON.stringify(this.data()));
  }
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isMark = (v: unknown): v is Bookmark =>
  !!v &&
  typeof v === 'object' &&
  Number.isInteger((v as Bookmark).step) &&
  (v as Bookmark).step >= 1 &&
  isText((v as Bookmark).text);
