// Offline validation for src/lib/nabrTracker.ts and the Nabr mapping in src/lib/wordHighlight.ts.
// Fixtures follow the documented Nabr v2 TILAWA_RESULT payload
// (https://qurani.ai/docs/2-advanced-tools/qrc/streaming): confirmed_words/skipped_words are
// incremental, pending_words is a full snapshot, and mistakes arrive after a word is confirmed.
import assert from 'node:assert/strict';
import { NabrTracker, nabrWordKey, parseNabrWordKey, type NabrWordHighlightState } from '../src/lib/nabrTracker';
import type { NabrResultEvent } from '../src/lib/nabrClient';
import { buildQuranWordOrdinals, getWordHighlightStatus } from '../src/lib/wordHighlight';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err instanceof Error ? err.message : err}`);
  }
}

const w = (chapter: number, verse: number, word: number) => ({ chapter, verse, word });

// Al-Fatihah 1:1 is "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" (4 words in the Hafs word-by-word edition).
const fatihahStart = { sessionId: 1, surahNumber: 1, startAyah: 1 };

function result(partial: Partial<NabrResultEvent>): NabrResultEvent {
  return {
    event: 'TILAWA_RESULT',
    exit_code: 6,
    chapter_index: 1,
    verse_index: 1,
    word_index: 1,
    pending_words: [],
    confirmed_words: [],
    skipped_words: [],
    substituted_words: [],
    tajweed_mistakes: [],
    letter_mistakes: [],
    searching: false,
    ...partial,
  };
}

await check('word ids are surah:ayah:word and parse back losslessly', () => {
  const key = nabrWordKey(1, 2, 3);
  assert.equal(key, '1:2:3');
  assert.deepEqual(parseNabrWordKey(key), { chapter: 1, verse: 2, word: 3 });
  assert.equal(parseNabrWordKey('1:0:3'), null);
});

await check('confirmed words accumulate across incremental results and leave pending', () => {
  const tracker = new NabrTracker(fatihahStart);
  const first = tracker.applyResult(
    result({
      confirmed_words: [w(1, 1, 1), w(1, 1, 2)],
      pending_words: [w(1, 1, 3)],
      verse_index: 1,
      word_index: 2,
    })
  );
  assert.deepEqual([...first.confirmedKeys], ['1:1:1', '1:1:2']);
  assert.deepEqual([...first.pendingKeys], ['1:1:3']);
  // Documents: verse_index/word_index give the last confirmed word when confirmed_words is not empty,
  // and the pending list holds the words currently being heard.
  assert.equal(first.activeKey, '1:1:3');

  const second = tracker.applyResult(result({ verse_index: 1, word_index: 3 }));
  // No new confirmations: earlier confirmed words must stay highlighted.
  assert.deepEqual([...second.confirmedKeys], ['1:1:1', '1:1:2']);
  assert.equal(second.pendingKeys.size, 0);
  // Next expected word comes straight from Nabr's reported position.
  assert.equal(second.activeKey, '1:1:3');
});

await check('pending_words replaces the previous snapshot instead of growing', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ pending_words: [w(1, 1, 1), w(1, 1, 2)] }));
  const next = tracker.applyResult(result({ pending_words: [w(1, 1, 2)] }));
  assert.deepEqual([...next.pendingKeys], ['1:1:2']);
  const empty = tracker.applyResult(result({ pending_words: [] }));
  assert.equal(empty.pendingKeys.size, 0);
});

await check('skipped words are marked skipped and never confirmed', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 1, 1)] }));
  const snap = tracker.applyResult(result({ skipped_words: [w(1, 1, 2)], verse_index: 1, word_index: 2 }));
  assert.equal(snap.skippedKeys.has('1:1:2'), true);
  assert.equal(snap.confirmedKeys.has('1:1:2'), false);
  assert.equal(tracker.getWordStatus('1:1:2'), 'skipped');
});

await check('substituted word marks the expected word incorrect with its localized message', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 1, 1)] }));
  const snap = tracker.applyResult(
    result({
      substituted_words: [
        {
          chapter: 1,
          verse: 1,
          word: 1,
          said: w(1, 1, 4),
          speech_like: 'الرَّحِيمِ',
          message: 'Anda membaca (الرَّحِيمِ) bukan (بِسْمِ)',
        },
      ],
    })
  );
  assert.equal(snap.incorrectKeys.has('1:1:1'), true);
  assert.equal(snap.mistakes.length, 1);
  assert.equal(snap.mistakes[0].kind, 'substitution');
  assert.equal(snap.mistakes[0].message, 'Anda membaca (الرَّحِيمِ) bukan (بِسْمِ)');
  assert.equal(snap.mistakes[0].speechLike, 'الرَّحِيمِ');
});

await check('tajweed and letter mistakes mark the word incorrect and re-grading is deduplicated', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 1, 2)] }));
  const graded = tracker.applyResult(
    result({
      tajweed_mistakes: [
        {
          chapter: 1,
          verse: 1,
          word: 2,
          letter: 3,
          speech_like: 'اللَّهِ',
          message: 'Ghunnah berlebih',
          error_code: 'ghunna_extra',
        },
      ],
      letter_mistakes: [
        {
          chapter: 1,
          verse: 1,
          word: 2,
          letter: 0,
          speech_like: 'اللَّهِ',
          message: 'Huruf dihilangkan',
          error_code: 'letters_missed',
        },
      ],
    })
  );
  assert.equal(graded.incorrectKeys.has('1:1:2'), true);
  assert.equal(graded.mistakes.length, 2);
  assert.equal(graded.mistakes[0].errorCode, 'ghunna_extra');
  assert.equal(graded.mistakes[1].kind, 'letter');

  // Nabr re-grades a confirmed word on every later result that still hears it.
  const repeat = tracker.applyResult(
    result({
      tajweed_mistakes: [
        {
          chapter: 1,
          verse: 1,
          word: 2,
          letter: 3,
          speech_like: 'اللَّهِ',
          message: 'Ghunnah berlebih',
          error_code: 'ghunna_extra',
        },
      ],
    })
  );
  assert.equal(repeat, graded, 'identical result must return the same snapshot (no re-render)');
  assert.equal(tracker.getSnapshot().mistakes.length, 2);
});

await check('uncertain pending words are never promoted to confirmed', () => {
  const tracker = new NabrTracker(fatihahStart);
  const snap = tracker.applyResult(
    result({ pending_words: [w(1, 1, 1), w(1, 1, 2)], confirmed_words: [] })
  );
  assert.equal(snap.confirmedKeys.size, 0);
  assert.equal(snap.pendingKeys.size, 2);
  assert.equal(tracker.getWordStatus(nabrWordKey(1, 1, 1)), 'pending');
});

await check('search mode keeps candidates tentative and tracks the chapter from each word', () => {
  const tracker = new NabrTracker(fatihahStart);
  const snap = tracker.applyResult(
    result({
      searching: true,
      chapter_index: 0,
      verse_index: 0,
      word_index: 0,
      pending_words: [w(2, 255, 1), w(2, 255, 2)],
    })
  );
  assert.equal(snap.searching, true);
  assert.equal(snap.confirmedKeys.size, 0);
  assert.equal(snap.activeKey, '2:255:2');
  assert.equal(snap.position, null);
});

await check('exit_code 8 marks the surah finished and clears the active cursor', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 7, 3)], verse_index: 1, word_index: 7 }));
  const done = tracker.applyResult(result({ exit_code: 8, chapter_index: 1, verse_index: 7, word_index: 3 }));
  assert.equal(done.surahFinished, true);
  assert.equal(done.activeKey, null);
  assert.equal(done.lastExitCode, 8);
});

await check('resume position follows the last reported Nabr position', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 2, 1)], verse_index: 2, word_index: 1 }));
  assert.deepEqual(tracker.getResumePosition(), { surahNumber: 1, ayahNumber: 2, wordIndex: 1 });
});

await check('getWordHighlightStatus maps Nabr states onto 1-based word ids', () => {
  const tracker = new NabrTracker(fatihahStart);
  const snap: NabrWordHighlightState = tracker.applyResult(
    result({
      confirmed_words: [w(1, 1, 1)],
      skipped_words: [w(1, 1, 2)],
      pending_words: [w(1, 1, 3)],
      verse_index: 1,
      word_index: 1,
    })
  );
  const base = { surahNumber: 1, ayahNumber: 1, engineResult: null, engineRef: null, nabrState: snap };
  const first = getWordHighlightStatus({ ...base, wordIndex: 0 });
  assert.equal(first.status, 'confirmed');
  assert.equal(first.active, false);
  assert.equal(getWordHighlightStatus({ ...base, wordIndex: 1 }).status, 'skipped');
  const third = getWordHighlightStatus({ ...base, wordIndex: 2 });
  assert.equal(third.status, 'pending');
  assert.equal(third.active, true);
  assert.equal(getWordHighlightStatus({ ...base, wordIndex: 3 }).status, 'none');
  // Another surah's words are never matched by the same numeric position.
  assert.equal(
    getWordHighlightStatus({ ...base, surahNumber: 2, ayahNumber: 1, wordIndex: 0 }).status,
    'none'
  );
});

await check('incorrect words expose the Nabr correction message as the reason', () => {
  const tracker = new NabrTracker(fatihahStart);
  tracker.applyResult(result({ confirmed_words: [w(1, 1, 1)] }));
  const snap = tracker.applyResult(
    result({
      letter_mistakes: [
        {
          chapter: 1,
          verse: 1,
          word: 1,
          letter: 2,
          speech_like: 'بِسْمِ',
          message: 'Ada penambahan huruf',
          error_code: 'letters_extra',
        },
      ],
    })
  );
  const hl = getWordHighlightStatus({
    surahNumber: 1,
    ayahNumber: 1,
    wordIndex: 0,
    engineResult: null,
    engineRef: null,
    nabrState: snap,
  });
  assert.equal(hl.status, 'incorrect');
  assert.equal(hl.reason, 'Ada penambahan huruf');
});

await check('Quran word ordinals skip standalone waqf glyphs', () => {
  const tokens = ['بِسْمِ', '\u06DA', 'ٱللَّهِ', '\u06D6', 'ٱلرَّحْمَٰنِ'];
  const ordinals = buildQuranWordOrdinals(tokens);
  assert.deepEqual(ordinals, [0, -1, 1, -1, 2]);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
