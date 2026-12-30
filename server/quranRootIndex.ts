/**
 * In-memory Qur'an root concordance & derived morphology index.
 * Lazily downloads the open-source mustafa0x/quran-morphology corpus (all 6,236 ayahs,
 * ~5.1 MB Arabic Unicode) once per server lifecycle, then answers root lookups in < 5ms.
 */

const CORPUS_URL =
  'https://cdn.jsdelivr.net/gh/mustafa0x/quran-morphology@master/quran-morphology.txt';

export interface RootMorphForm {
  lemma: string;
  sampleWord: string;
  pos: string;
  derivedTag?: string;
  count: number;
  ayahCount: number;
  sampleAyahs: string[];
}

export interface QuranRootStats {
  root: string;
  normalizedRoot: string;
  totalOccurrences: number;
  ayahCount: number;
  formsCount: number;
  forms: RootMorphForm[];
  sampleAyahs: string[];
}

interface InternalFormBucket {
  lemma: string;
  sampleWord: string;
  pos: string;
  derivedTag?: string;
  count: number;
  ayahSet: Set<string>;
  sampleAyahs: string[];
}

interface InternalRootBucket {
  displayRoot: string;
  totalOccurrences: number;
  ayahSet: Set<string>;
  sampleAyahs: string[];
  forms: Map<string, InternalFormBucket>;
}

const ARABIC_DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s·・-]/g;

export function normalizeArabicRoot(raw: string): string {
  return raw
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

export function isValidArabicRootQuery(raw: string): boolean {
  const cleaned = raw.replace(ARABIC_DIACRITICS_RE, '').trim();
  if (cleaned.length < 1 || cleaned.length > 10) return false;
  return /^[\u0621-\u064A\u0671]+$/.test(cleaned);
}

let cachedIndex: Map<string, InternalRootBucket> | null = null;
let loadPromise: Promise<Map<string, InternalRootBucket>> | null = null;

function extractDerivedTag(features: string, pos: string): string | undefined {
  if (features.includes('ACT_PCPL')) return 'ACT_PCPL';
  if (features.includes('PASS_PCPL')) return 'PASS_PCPL';
  if (features.includes('VN')) return 'VN';
  if (features.includes('ADJ')) return 'ADJ';
  const vfMatch = features.match(/\bVF:(\d+)\b/);
  if (vfMatch && pos === 'V') return `VF:${vfMatch[1]}`;
  return undefined;
}

function parseCorpus(text: string): Map<string, InternalRootBucket> {
  const index = new Map<string, InternalRootBucket>();
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 4) continue;

    const locParts = parts[0].split(':');
    if (locParts.length < 2) continue;
    const ayahKey = `${locParts[0]}:${locParts[1]}`;

    const surfaceWord = parts[1].trim();
    const pos = parts[2].trim();
    const features = parts[3];

    const rootMatch = features.match(/(?:^|\|)ROOT:([^|\s]+)/);
    if (!rootMatch) continue;
    const rawRoot = rootMatch[1].trim();
    if (!rawRoot) continue;

    const normRoot = normalizeArabicRoot(rawRoot);
    if (!normRoot) continue;

    const lemMatch = features.match(/(?:^|\|)LEM:([^|\s]+)/);
    const lemma = (lemMatch ? lemMatch[1].trim() : surfaceWord) || surfaceWord;
    const derivedTag = extractDerivedTag(features, pos);

    let bucket = index.get(normRoot);
    if (!bucket) {
      bucket = {
        displayRoot: rawRoot,
        totalOccurrences: 0,
        ayahSet: new Set<string>(),
        sampleAyahs: [],
        forms: new Map<string, InternalFormBucket>(),
      };
      index.set(normRoot, bucket);
    }

    bucket.totalOccurrences += 1;
    if (!bucket.ayahSet.has(ayahKey)) {
      bucket.ayahSet.add(ayahKey);
      if (bucket.sampleAyahs.length < 18) {
        bucket.sampleAyahs.push(ayahKey);
      }
    }

    const formKey = `${pos}|${derivedTag ?? ''}|${lemma}`;
    let formBucket = bucket.forms.get(formKey);
    if (!formBucket) {
      formBucket = {
        lemma,
        sampleWord: surfaceWord,
        pos,
        derivedTag,
        count: 0,
        ayahSet: new Set<string>(),
        sampleAyahs: [],
      };
      bucket.forms.set(formKey, formBucket);
    }

    formBucket.count += 1;
    if (!formBucket.ayahSet.has(ayahKey)) {
      formBucket.ayahSet.add(ayahKey);
      if (formBucket.sampleAyahs.length < 6) {
        formBucket.sampleAyahs.push(ayahKey);
      }
    }
  }

  return index;
}

async function ensureIndexLoaded(): Promise<Map<string, InternalRootBucket>> {
  if (cachedIndex) return cachedIndex;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const res = await fetch(CORPUS_URL, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Qur'an morphology corpus (HTTP ${res.status})`);
    }
    const text = await res.text();
    const parsed = parseCorpus(text);
    if (parsed.size < 100) {
      throw new Error('Parsed Qur\'an morphology corpus appears incomplete.');
    }
    cachedIndex = parsed;
    return parsed;
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export async function lookupQuranRootStats(rawRoot: string): Promise<QuranRootStats | null> {
  const norm = normalizeArabicRoot(rawRoot);
  if (!norm) return null;

  const index = await ensureIndexLoaded();
  const bucket = index.get(norm);
  if (!bucket) return null;

  const allForms = Array.from(bucket.forms.values()).sort((a, b) => b.count - a.count);

  const forms: RootMorphForm[] = allForms.slice(0, 24).map((f) => ({
    lemma: f.lemma,
    sampleWord: f.sampleWord,
    pos: f.pos,
    derivedTag: f.derivedTag,
    count: f.count,
    ayahCount: f.ayahSet.size,
    sampleAyahs: f.sampleAyahs,
  }));

  return {
    root: bucket.displayRoot,
    normalizedRoot: norm,
    totalOccurrences: bucket.totalOccurrences,
    ayahCount: bucket.ayahSet.size,
    formsCount: allForms.length,
    forms,
    sampleAyahs: bucket.sampleAyahs,
  };
}
