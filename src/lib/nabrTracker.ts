// Deterministic mapper from Nabr v2 `TILAWA_RESULT` payloads onto Quran word ids.
//
// Protocol semantics (https://qurani.ai/docs/2-advanced-tools/qrc/streaming):
// - `confirmed_words` / `skipped_words` are reported once, only the words that are new in this result.
// - `pending_words` is a full snapshot of tentative words after the confirmed position: replace it every result.
// - `substituted_words`, `tajweed_mistakes`, `letter_mistakes` grade a word a few results after it was confirmed.
// - `verse_index` / `word_index` give the last confirmed word when `confirmed_words` is non-empty,
//   otherwise the next expected word.
//
// Word ids are `surah:ayah:word` with 1-based indexes, matching Nabr's `QRCWord` and the Hafs
// word-by-word edition used for the mushaf text. Quranic text itself is never generated here.

import type {
  NabrMistakeRef,
  NabrResultEvent,
  NabrSubstitution,
  NabrWordRef,
} from './nabrClient';

export type NabrWordStatus = 'unread' | 'pending' | 'confirmed' | 'skipped' | 'incorrect';

export interface NabrWordMistake {
  kind: 'substitution' | 'tajweed' | 'letter';
  key: string;
  chapter: number;
  verse: number;
  word: number;
  /** Zero-based phoneme index reported by Nabr (tajweed / letter mistakes only). */
  letter?: number;
  errorCode?: string | null;
  speechLike?: string;
  /** Localized correction message from Nabr. Empty when Nabr sent none. */
  message: string;
}

export interface NabrWordPosition {
  chapter: number;
  verse: number;
  word: number;
}

export interface NabrWordHighlightState {
  sessionId: number;
  /** Surah the session was started in. */
  surahNumber: number;
  startAyah: number;
  confirmedKeys: ReadonlySet<string>;
  pendingKeys: ReadonlySet<string>;
  skippedKeys: ReadonlySet<string>;
  incorrectKeys: ReadonlySet<string>;
  mistakesByKey: ReadonlyMap<string, NabrWordMistake[]>;
  mistakes: NabrWordMistake[];
  /** Word id the reciter is on right now (pending word, or next expected word). */
  activeKey: string | null;
  /** Raw `chapter_index` / `verse_index` / `word_index` reported by Nabr. */
  position: NabrWordPosition | null;
  lastExitCode: number | null;
  surahFinished: boolean;
  searching: boolean;
  resultCount: number;
  updatedAt: number;
}

export function nabrWordKey(chapter: number, verse: number, word: number): string {
  return `${chapter}:${verse}:${word}`;
}

export function parseNabrWordKey(key: string): NabrWordPosition | null {
  const [chapter, verse, word] = key.split(':').map((part) => Number(part));
  if (![chapter, verse, word].every((n) => Number.isFinite(n) && n > 0)) return null;
  return { chapter, verse, word };
}

function toWordRef(raw: unknown): NabrWordRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const chapter = Number(rec.chapter);
  const verse = Number(rec.verse);
  const word = Number(rec.word);
  if (![chapter, verse, word].every((n) => Number.isFinite(n) && n > 0)) return null;
  return { chapter, verse, word };
}

function toWordRefs(raw: unknown): NabrWordRef[] {
  if (!Array.isArray(raw)) return [];
  const out: NabrWordRef[] = [];
  for (const item of raw) {
    const ref = toWordRef(item);
    if (ref) out.push(ref);
  }
  return out;
}

function toMistakeRef(raw: unknown): NabrMistakeRef | null {
  const ref = toWordRef(raw);
  if (!ref) return null;
  const rec = raw as Record<string, unknown>;
  return {
    ...ref,
    letter: Number.isFinite(Number(rec.letter)) ? Number(rec.letter) : 0,
    speech_like: typeof rec.speech_like === 'string' ? rec.speech_like : '',
    message: typeof rec.message === 'string' ? rec.message : '',
    error_code: typeof rec.error_code === 'string' ? rec.error_code : null,
  };
}

function toSubstitution(raw: unknown): NabrSubstitution | null {
  const ref = toWordRef(raw);
  if (!ref) return null;
  const rec = raw as Record<string, unknown>;
  return {
    ...ref,
    said: toWordRef(rec.said),
    speech_like: typeof rec.speech_like === 'string' ? rec.speech_like : undefined,
    message: typeof rec.message === 'string' ? rec.message : undefined,
  };
}

function positiveOrNull(value: unknown): number | null {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

interface TrackerInit {
  sessionId: number;
  surahNumber: number;
  startAyah: number;
}

export class NabrTracker {
  private readonly sessionId: number;
  private surahNumber: number;
  private readonly startAyah: number;

  private confirmed = new Set<string>();
  private pending = new Set<string>();
  private skipped = new Set<string>();
  private incorrect = new Set<string>();
  private mistakesByKey = new Map<string, NabrWordMistake[]>();
  private mistakes: NabrWordMistake[] = [];
  private seenMistakes = new Set<string>();

  private activeKey: string | null = null;
  private position: NabrWordPosition | null = null;
  private lastExitCode: number | null = null;
  private surahFinished = false;
  private searching = false;
  private resultCount = 0;
  private updatedAt = 0;

  private snapshot: NabrWordHighlightState;

  constructor(init: TrackerInit) {
    this.sessionId = init.sessionId;
    this.surahNumber = init.surahNumber;
    this.startAyah = init.startAyah;
    this.snapshot = this.buildSnapshot();
  }

  getSnapshot(): NabrWordHighlightState {
    return this.snapshot;
  }

  /** Status of one word id, in display precedence order. */
  getWordStatus(key: string): NabrWordStatus {
    if (this.skipped.has(key)) return 'skipped';
    if (this.incorrect.has(key)) return 'incorrect';
    if (this.confirmed.has(key)) return 'confirmed';
    if (this.pending.has(key) || this.activeKey === key) return 'pending';
    return 'unread';
  }

  /** Position to resume from if the socket has to be re-established. */
  getResumePosition(): { surahNumber: number; ayahNumber: number; wordIndex: number } {
    if (this.position) {
      return {
        surahNumber: this.position.chapter,
        ayahNumber: this.position.verse,
        wordIndex: this.position.word,
      };
    }
    return { surahNumber: this.surahNumber, ayahNumber: this.startAyah, wordIndex: 1 };
  }

  applyResult(ev: NabrResultEvent): NabrWordHighlightState {
    let changed = false;
    this.resultCount += 1;

    const exitCode = typeof ev.exit_code === 'number' ? ev.exit_code : null;
    if (exitCode !== this.lastExitCode) {
      this.lastExitCode = exitCode;
      changed = true;
    }

    const searching = ev.searching === true;
    if (searching !== this.searching) {
      this.searching = searching;
      changed = true;
    }

    const chapter = positiveOrNull(ev.chapter_index);
    const verse = positiveOrNull(ev.verse_index);
    const word = positiveOrNull(ev.word_index);
    if (chapter && verse && word) {
      const prev = this.position;
      if (!prev || prev.chapter !== chapter || prev.verse !== verse || prev.word !== word) {
        this.position = { chapter, verse, word };
        changed = true;
      }
      if (chapter !== this.surahNumber) {
        this.surahNumber = chapter;
        changed = true;
      }
    }

    // 1. Pending words: full snapshot from Nabr, so it replaces the previous list.
    const nextPending = new Set<string>();
    for (const ref of toWordRefs(ev.pending_words)) {
      const key = nabrWordKey(ref.chapter, ref.verse, ref.word);
      if (this.confirmed.has(key) || this.skipped.has(key) || this.incorrect.has(key)) continue;
      nextPending.add(key);
    }
    if (!setsEqual(nextPending, this.pending)) {
      this.pending = nextPending;
      changed = true;
    }

    if (searching) {
      const lastPending = lastOf(toWordRefs(ev.pending_words));
      const activeKey = lastPending
        ? nabrWordKey(lastPending.chapter, lastPending.verse, lastPending.word)
        : null;
      if (activeKey !== this.activeKey) {
        this.activeKey = activeKey;
        changed = true;
      }
      return this.commit(changed);
    }

    // 2. Newly confirmed words.
    const confirmedRaw = Array.isArray(ev.confirmed_words)
      ? ev.confirmed_words
      : Array.isArray(ev.correct_words)
        ? ev.correct_words
        : [];
    const confirmedRefs = toWordRefs(confirmedRaw);
    for (const ref of confirmedRefs) {
      const key = nabrWordKey(ref.chapter, ref.verse, ref.word);
      if (!this.confirmed.has(key)) {
        this.confirmed.add(key);
        changed = true;
      }
      if (this.pending.delete(key)) changed = true;
      if (this.skipped.delete(key)) changed = true;
    }

    // 3. Skipped words (omitted or unrecognizable).
    for (const ref of toWordRefs(ev.skipped_words)) {
      const key = nabrWordKey(ref.chapter, ref.verse, ref.word);
      if (!this.skipped.has(key)) {
        this.skipped.add(key);
        changed = true;
      }
      if (this.confirmed.delete(key)) changed = true;
      if (this.pending.delete(key)) changed = true;
    }

    // 4. Substituted words: the expected word was confirmed, then a different word was read.
    for (const raw of Array.isArray(ev.substituted_words) ? ev.substituted_words : []) {
      const sub = toSubstitution(raw);
      if (!sub) continue;
      if (this.addSubstitution(sub)) changed = true;
    }

    // 5. Tajweed and phonetic (letter) mistakes reported for graded words.
    for (const raw of Array.isArray(ev.tajweed_mistakes) ? ev.tajweed_mistakes : []) {
      const m = toMistakeRef(raw);
      if (!m) continue;
      if (this.addMistake('tajweed', m)) changed = true;
    }
    for (const raw of Array.isArray(ev.letter_mistakes) ? ev.letter_mistakes : []) {
      const m = toMistakeRef(raw);
      if (!m) continue;
      if (this.addMistake('letter', m)) changed = true;
    }

    // 6. Active position: the pending words being heard, otherwise Nabr's reported position.
    //    When confirmed_words is empty, verse_index/word_index is the next expected word.
    const lastPending = lastOf(toWordRefs(ev.pending_words));
    let nextActive: string | null = null;
    if (lastPending) {
      nextActive = nabrWordKey(lastPending.chapter, lastPending.verse, lastPending.word);
    } else if (confirmedRefs.length > 0) {
      const lastConfirmed = confirmedRefs[confirmedRefs.length - 1];
      nextActive = nabrWordKey(lastConfirmed.chapter, lastConfirmed.verse, lastConfirmed.word);
    } else if (exitCode !== 8 && this.position) {
      nextActive = nabrWordKey(this.position.chapter, this.position.verse, this.position.word);
    }
    if (nextActive !== this.activeKey) {
      this.activeKey = nextActive;
      changed = true;
    }

    // 7. exit_code 8 marks the surah as finished.
    if (exitCode === 8 && !this.surahFinished) {
      this.surahFinished = true;
      changed = true;
    }

    return this.commit(changed);
  }

  private addSubstitution(sub: NabrSubstitution): boolean {
    const key = nabrWordKey(sub.chapter, sub.verse, sub.word);
    let changed = false;
    if (!this.incorrect.has(key)) {
      this.incorrect.add(key);
      changed = true;
    }
    const message = (sub.message ?? '').trim();
    const speechLike = (sub.speech_like ?? '').trim();
    changed = this.recordMistake(
      {
        kind: 'substitution',
        key,
        chapter: sub.chapter,
        verse: sub.verse,
        word: sub.word,
        speechLike: speechLike || undefined,
        message,
      },
      changed
    );
    return changed;
  }

  private addMistake(kind: 'tajweed' | 'letter', m: NabrMistakeRef): boolean {
    const key = nabrWordKey(m.chapter, m.verse, m.word);
    let changed = false;
    // A skipped word stays skipped; it was already reported as missing.
    if (!this.skipped.has(key) && !this.incorrect.has(key)) {
      this.incorrect.add(key);
      changed = true;
    }
    changed = this.recordMistake(
      {
        kind,
        key,
        chapter: m.chapter,
        verse: m.verse,
        word: m.word,
        letter: m.letter,
        errorCode: m.error_code ?? null,
        speechLike: m.speech_like || undefined,
        message: (m.message ?? '').trim(),
      },
      changed
    );
    return changed;
  }

  private recordMistake(mistake: NabrWordMistake, changed: boolean): boolean {
    // Nabr re-grades a confirmed word on every later result that still hears it:
    // keep one entry per (kind, word, letter, error_code, message).
    const id = [
      mistake.kind,
      mistake.key,
      mistake.letter ?? '',
      mistake.errorCode ?? '',
      mistake.message,
    ].join('|');
    if (this.seenMistakes.has(id)) return changed;
    this.seenMistakes.add(id);
    const list = this.mistakesByKey.get(mistake.key);
    if (list) list.push(mistake);
    else this.mistakesByKey.set(mistake.key, [mistake]);
    this.mistakes = [...this.mistakes, mistake];
    return true;
  }

  private commit(changed: boolean): NabrWordHighlightState {
    if (!changed) return this.snapshot;
    this.updatedAt = Date.now();
    this.snapshot = this.buildSnapshot();
    return this.snapshot;
  }

  private buildSnapshot(): NabrWordHighlightState {
    return {
      sessionId: this.sessionId,
      surahNumber: this.surahNumber,
      startAyah: this.startAyah,
      confirmedKeys: this.confirmed,
      pendingKeys: this.pending,
      skippedKeys: this.skipped,
      incorrectKeys: this.incorrect,
      mistakesByKey: this.mistakesByKey,
      mistakes: this.mistakes,
      activeKey: this.activeKey,
      position: this.position,
      lastExitCode: this.lastExitCode,
      surahFinished: this.surahFinished,
      searching: this.searching,
      resultCount: this.resultCount,
      updatedAt: this.updatedAt,
    };
  }
}

function lastOf<T>(list: T[]): T | null {
  return list.length > 0 ? list[list.length - 1] : null;
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}
