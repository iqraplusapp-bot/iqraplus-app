export type WordMatchStatus = 'pending' | 'active' | 'correct' | 'close' | 'error';

export interface AlignedWord {
  key: string; // `${ayahNumber}-${wordIndex}`
  ayahNumber: number;
  wordIndex: number;
  arabic: string;
  normalized: string;
  status: WordMatchStatus;
  spoken?: string;
}

/**
 * Strip tashkeel (harakat), tatweel, waqf marks, and normalize Arabic variants
 * so spoken Arabic STT transcripts align accurately against Uthmani mushaf text.
 */
export function normalizeArabic(input: string): string {
  return input
    // Remove Quranic annotation signs & harakat
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    // Remove tatweel
    .replace(/\u0640/g, '')
    // Normalize alif variants
    .replace(/[أإآٱ]/g, 'ا')
    // Normalize hamza carriers lightly for STT tolerance
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    // Normalize alif maqsura -> ya
    .replace(/ى/g, 'ي')
    // Normalize ta marbuta -> ha
    .replace(/ة/g, 'ه')
    // Keep only Arabic letters & whitespace
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function wordSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Common Uthmani/STT tolerance: leading "ال" or silent alif
  const sa = a.replace(/^ال/, '');
  const sb = b.replace(/^ال/, '');
  if (sa && sb && sa === sb) return 0.96;

  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }

  const maxLen = Math.max(m, n);
  return maxLen === 0 ? 1 : (maxLen - dp[n]) / maxLen;
}

/**
 * Incrementally align spoken Arabic words starting from the current cursor position.
 * Looks ahead up to 3 words so skipped or repeated words recover gracefully without stalling.
 */
export function alignSpokenChunk(
  words: AlignedWord[],
  cursorIndex: number,
  spokenTokens: string[],
  isFinal: boolean
): {
  nextWords: AlignedWord[];
  nextCursor: number;
  lastMatchedKey: string | null;
} {
  if (spokenTokens.length === 0 || cursorIndex >= words.length) {
    return { nextWords: words, nextCursor: cursorIndex, lastMatchedKey: null };
  }

  const updated = words.slice();
  let cursor = cursorIndex;
  let lastMatchedKey: string | null = null;

  for (const rawTok of spokenTokens) {
    const tok = normalizeArabic(rawTok);
    if (!tok || cursor >= updated.length) continue;

    // Look ahead window of 4 words
    let bestIdx = -1;
    let bestSim = 0;
    const limit = Math.min(updated.length, cursor + 4);
    for (let i = cursor; i < limit; i++) {
      const sim = wordSimilarity(updated[i].normalized, tok);
      // Slight preference for the immediate expected word
      const score = sim - (i - cursor) * 0.05;
      if (sim > 0.5 && score > bestSim) {
        bestSim = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      const rawSim = wordSimilarity(updated[bestIdx].normalized, tok);
      // Mark any skipped words between cursor and bestIdx as error if final
      for (let k = cursor; k < bestIdx; k++) {
        if (updated[k].status === 'pending' || updated[k].status === 'active') {
          updated[k] = {
            ...updated[k],
            status: isFinal ? 'error' : 'close',
          };
        }
      }
      const status: WordMatchStatus =
        rawSim >= 0.8 ? 'correct' : rawSim >= 0.55 ? 'close' : 'error';
      updated[bestIdx] = {
        ...updated[bestIdx],
        status,
        spoken: rawTok,
      };
      lastMatchedKey = updated[bestIdx].key;
      cursor = bestIdx + 1;
    } else if (isFinal) {
      // Finalized mismatch on current word
      updated[cursor] = {
        ...updated[cursor],
        status: 'error',
        spoken: rawTok,
      };
      lastMatchedKey = updated[cursor].key;
      cursor += 1;
    } else {
      // Interim non-match: highlight gently as close/checking without advancing cursor
      if (updated[cursor].status === 'pending' || updated[cursor].status === 'active') {
        updated[cursor] = {
          ...updated[cursor],
          status: 'close',
          spoken: rawTok,
        };
      }
    }
  }

  // Clear old active marker & place new active cursor
  for (let i = 0; i < updated.length; i++) {
    if (updated[i].status === 'active') {
      updated[i] = { ...updated[i], status: 'pending' };
    }
  }
  if (cursor < updated.length && updated[cursor].status === 'pending') {
    updated[cursor] = { ...updated[cursor], status: 'active' };
  }

  return { nextWords: updated, nextCursor: cursor, lastMatchedKey };
}
