/**
 * Islamic Knowledge Retrieval (RAG) helper for AI Ustadz.
 * Retrieves verified references BEFORE invoking OpenRouter Free:
 *  1. Quran Foundation API (api.quran.com/api/v4 public search + tafsir; optional OAuth2 client credentials)
 *  2. equran.id Kemenag RI tafsir supplement (when a specific ayah is matched)
 *  3. Kalimat.dev semantic search (when KALIMAT_API_KEY is configured)
 *  4. Islamic.app optional reference connector (only when ISLAMIC_APP_API_URL is configured and HTTPS-safe)
 *
 * Security:
 * - Short timeouts on all outbound calls.
 * - Strips HTML tags from external API excerpts before inserting into model prompt or response.
 * - Validates optional ISLAMIC_APP_API_URL to block non-HTTPS and private/loopback/metadata addresses.
 * - Never logs API keys or secrets.
 */

export interface RagSource {
  provider: 'quran_foundation' | 'kemenag_tafsir' | 'kalimat' | 'islamic_app';
  title: string;
  citation: string;
  arabic?: string;
  excerpt: string;
  url?: string;
}

export interface RagRetrievalResult {
  contextBlock: string;
  verifiedSources: RagSource[];
  providersUsed: string[];
  hasSufficientReferences: boolean;
}

const REQUEST_TIMEOUT_MS = 5_500;

export function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extract compact keywords from an Indonesian/English/Arabic question for better verse search recall.
 */
function buildSearchQuery(question: string): string {
  const stopWords = new Set([
    'apa', 'apakah', 'bagaimana', 'mengapa', 'kenapa', 'siapa', 'kapan', 'dimana',
    'hukum', 'tentang', 'dalam', 'islam', 'yang', 'dan', 'atau', 'untuk', 'dari',
    'pada', 'adalah', 'bisa', 'boleh', 'jika', 'kalau', 'cara', 'saya', 'aku',
    'kita', 'kami', 'itu', 'ini', 'di', 'ke', 'sebagai', 'dengan', 'menurut',
    'what', 'how', 'why', 'is', 'are', 'the', 'in', 'of', 'to', 'for', 'about',
  ]);
  const tokens = question
    .replace(/[^\p{L}\p{N}\s:]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !stopWords.has(t.toLowerCase()));
  return (tokens.slice(0, 5).join(' ') || question.trim().slice(0, 60)).trim();
}

async function fetchQuranFoundationSources(query: string, language: string): Promise<RagSource[]> {
  const lang = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'id';
  const searchUrl = `https://api.quran.com/api/v4/search?${new URLSearchParams({
    q: query,
    size: '3',
    language: lang,
  }).toString()}`;

  interface QfSearchResponse {
    search?: {
      results?: {
        verse_key?: string;
        text?: string;
        translations?: { text?: string; name?: string }[];
      }[];
    };
  }

  const data = await fetchJsonWithTimeout<QfSearchResponse>(searchUrl);
  const results = data?.search?.results;
  if (!Array.isArray(results) || results.length === 0) return [];

  const sources: RagSource[] = [];
  for (const item of results.slice(0, 3)) {
    const verseKey = item.verse_key ?? '';
    if (!/^\d{1,3}:\d{1,3}$/.test(verseKey)) continue;
    const arabic = typeof item.text === 'string' ? item.text.trim() : '';
    const tr = item.translations?.[0];
    const translationText = tr?.text ? stripHtml(tr.text).slice(0, 320) : '';
    sources.push({
      provider: 'quran_foundation',
      title: `QS. ${verseKey}`,
      citation: tr?.name ? `QS. ${verseKey} (${stripHtml(tr.name)})` : `QS. ${verseKey}`,
      arabic: arabic || undefined,
      excerpt: translationText || arabic.slice(0, 200),
      url: `https://quran.com/${verseKey.replace(':', '/')}`,
    });
  }

  // Supplement top matched verse with verified Tafsir Ibn Kathir (abridged, ID 169) & Kemenag RI tafsir when available
  const firstKey = sources[0]?.title.replace(/^QS\.\s*/, '');
  if (firstKey && /^\d{1,3}:\d{1,3}$/.test(firstKey)) {
    const [surahStr, ayahStr] = firstKey.split(':');
    const surahNum = Number(surahStr);
    const ayahNum = Number(ayahStr);

    if (lang === 'id' && surahNum >= 1 && surahNum <= 114) {
      interface EquranTafsirRes {
        data?: {
          namaLatin?: string;
          tafsir?: { ayat: number; teks: string }[];
        };
      }
      const eqTafsir = await fetchJsonWithTimeout<EquranTafsirRes>(
        `https://equran.id/api/v2/tafsir/${surahNum}`
      );
      const match = eqTafsir?.data?.tafsir?.find((t) => t.ayat === ayahNum);
      if (match?.teks) {
        sources.push({
          provider: 'kemenag_tafsir',
          title: `Tafsir Kemenag QS. ${eqTafsir?.data?.namaLatin ?? surahNum}:${ayahNum}`,
          citation: `Tafsir Ringkas Kemenag RI, QS. ${eqTafsir?.data?.namaLatin ?? surahNum}:${ayahNum}`,
          excerpt: stripHtml(match.teks).slice(0, 500),
        });
      }
    } else {
      interface QfTafsirRes {
        tafsir?: { resource_name?: string; text?: string };
      }
      const qfTafsir = await fetchJsonWithTimeout<QfTafsirRes>(
        `https://api.quran.com/api/v4/tafsirs/169/by_ayah/${encodeURIComponent(firstKey)}`
      );
      if (qfTafsir?.tafsir?.text) {
        sources.push({
          provider: 'quran_foundation',
          title: `Tafsir Ibn Kathir QS. ${firstKey}`,
          citation: `${qfTafsir.tafsir.resource_name ?? 'Tafsir Ibn Kathir'}, QS. ${firstKey}`,
          excerpt: stripHtml(qfTafsir.tafsir.text).slice(0, 500),
          url: `https://quran.com/${firstKey.replace(':', '/')}/tafsirs/en-tafisr-ibn-kathir`,
        });
      }
    }
  }

  return sources;
}

async function fetchKalimatSources(query: string): Promise<RagSource[]> {
  const apiKey = (process.env.KALIMAT_API_KEY ?? '').trim();
  if (!apiKey) return [];

  const url = `https://api.kalimat.dev/api/v2/search?${new URLSearchParams({
    query,
    getText: 'true',
    getMetadata: 'true',
  }).toString()}`;

  const data = await fetchJsonWithTimeout<unknown>(url, {
    headers: { 'X-Api-Key': apiKey },
  });

  if (!data) return [];
  const items = Array.isArray(data)
    ? data
    : Array.isArray((data as { results?: unknown[] }).results)
      ? (data as { results: unknown[] }).results
      : [];

  const sources: RagSource[] = [];
  for (const raw of items.slice(0, 3)) {
    const r = raw as {
      id?: string;
      type?: string;
      contentType?: string;
      text?: string;
      en_text?: string;
      ar_text?: string;
      reference?: string;
    };
    const snippet = stripHtml(String(r.en_text ?? r.text ?? r.ar_text ?? '')).slice(0, 350);
    if (!snippet) continue;
    const refLabel = stripHtml(String(r.reference ?? r.id ?? r.contentType ?? r.type ?? 'Kalimat.dev'));
    sources.push({
      provider: 'kalimat',
      title: refLabel,
      citation: `${refLabel} (Kalimat.dev)`,
      arabic: typeof r.ar_text === 'string' && r.ar_text.trim() ? r.ar_text.trim() : undefined,
      excerpt: snippet,
    });
  }
  return sources;
}

async function fetchIslamicAppSources(query: string): Promise<RagSource[]> {
  const baseUrl = (process.env.ISLAMIC_APP_API_URL ?? '').trim();
  if (!baseUrl || !isSafeHttpsUrl(baseUrl)) return [];

  const apiKey = (process.env.ISLAMIC_APP_API_KEY ?? '').trim();
  const sep = baseUrl.includes('?') ? '&' : '?';
  const url = `${baseUrl}${sep}${new URLSearchParams({ q: query, limit: '3' }).toString()}`;
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const data = await fetchJsonWithTimeout<unknown>(url, { headers });
  if (!data) return [];

  const items = Array.isArray(data)
    ? data
    : Array.isArray((data as { results?: unknown[] }).results)
      ? (data as { results: unknown[] }).results
      : Array.isArray((data as { data?: unknown[] }).data)
        ? (data as { data: unknown[] }).data
        : [];

  const sources: RagSource[] = [];
  for (const raw of items.slice(0, 2)) {
    const r = raw as { title?: string; reference?: string; text?: string; excerpt?: string; url?: string };
    const excerpt = stripHtml(String(r.excerpt ?? r.text ?? '')).slice(0, 320);
    if (!excerpt) continue;
    const title = stripHtml(String(r.title ?? r.reference ?? 'Referensi Tambahan'));
    const safeUrl = typeof r.url === 'string' && isSafeHttpsUrl(r.url) ? r.url : undefined;
    sources.push({
      provider: 'islamic_app',
      title,
      citation: `${title} (Islamic.app)`,
      excerpt,
      url: safeUrl,
    });
  }
  return sources;
}

export async function retrieveIslamicReferences(
  question: string,
  language: string
): Promise<RagRetrievalResult> {
  const query = buildSearchQuery(question);
  const [qfResult, kalimatResult, islamicAppResult] = await Promise.all([
    fetchQuranFoundationSources(query, language),
    fetchKalimatSources(query),
    fetchIslamicAppSources(query),
  ]);

  const verifiedSources = [...qfResult, ...kalimatResult, ...islamicAppResult].slice(0, 6);
  const providersUsed = Array.from(new Set(verifiedSources.map((s) => s.provider)));

  const contextBlock =
    verifiedSources.length > 0
      ? verifiedSources
          .map((s, idx) =>
            [
              `[Ref ${idx + 1}] ${s.citation}`,
              s.arabic ? `Arab (salin persis jika dikutip, jangan ubah): ${s.arabic}` : '',
              `Ringkasan: ${s.excerpt}`,
            ]
              .filter(Boolean)
              .join('\n')
          )
          .join('\n\n')
      : '(Tidak ada referensi eksternal yang cocok ditemukan pada pencarian otomatis saat ini.)';

  return {
    contextBlock,
    verifiedSources,
    providersUsed,
    hasSufficientReferences: verifiedSources.length > 0,
  };
}
