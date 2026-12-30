/**
 * Server-side Gemini AI Tahsin Coach powered by @google/genai Interactions API (`gemini-helium`).
 * Accepts learner recitation audio (base64 + validated audio MIME type) alongside the reference
 * ayah text, and returns calm, structured practice coaching strictly framed as AI coaching
 * (never religious rulings and never replacing calibrated acoustic engines like TajweedFormer).
 */
import { GoogleGenAI } from '@google/genai';

export const GEMINI_TAHSIN_MODEL = 'gemini-helium';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
]);

export type TahsinFocusAspect =
  | 'makhraj'
  | 'harakat'
  | 'mad'
  | 'ghunnah'
  | 'kelancaran'
  | 'kata_terlewat';

export interface GeminiTahsinFocusPoint {
  word: string;
  aspect: TahsinFocusAspect;
  tip: string;
}

export interface GeminiTahsinFeedback {
  heardTranscript: string;
  summary: string;
  accuracyHint: 'kuat' | 'baik' | 'perlu_latihan';
  focusPoints: GeminiTahsinFocusPoint[];
  practiceTip: string;
  provider: 'gemini-helium';
}

export class GeminiTahsinError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function normalizeAudioMime(rawMime: string): string | null {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!base) return null;
  if (!ALLOWED_AUDIO_MIMES.has(base)) return null;
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return base;
}

const VALID_ASPECTS = new Set<TahsinFocusAspect>([
  'makhraj',
  'harakat',
  'mad',
  'ghunnah',
  'kelancaran',
  'kata_terlewat',
]);

const FEEDBACK_SCHEMA = {
  type: 'object',
  properties: {
    heardTranscript: {
      type: 'string',
      description: 'Short Arabic transcript of what the learner actually recited.',
    },
    summary: {
      type: 'string',
      description: 'Warm, encouraging 2-3 sentence coaching summary in the requested language.',
    },
    accuracyHint: {
      type: 'string',
      enum: ['kuat', 'baik', 'perlu_latihan'],
    },
    focusPoints: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          aspect: {
            type: 'string',
            enum: ['makhraj', 'harakat', 'mad', 'ghunnah', 'kelancaran', 'kata_terlewat'],
          },
          tip: { type: 'string' },
        },
        required: ['word', 'aspect', 'tip'],
      },
    },
    practiceTip: {
      type: 'string',
      description: 'One concrete, gentle practice drill for the next repetition.',
    },
  },
  required: ['heardTranscript', 'summary', 'accuracyHint', 'focusPoints', 'practiceTip'],
} as const;

const LIVE_CHUNK_SCHEMA = {
  type: 'object',
  properties: {
    heardTranscript: { type: 'string' },
    accuracyHint: {
      type: 'string',
      enum: ['kuat', 'baik', 'perlu_latihan'],
    },
    focusPoints: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          aspect: {
            type: 'string',
            enum: ['makhraj', 'harakat', 'mad', 'ghunnah', 'kelancaran', 'kata_terlewat'],
          },
          tip: { type: 'string' },
        },
        required: ['word', 'aspect', 'tip'],
      },
    },
    summary: { type: 'string' },
  },
  required: ['heardTranscript', 'accuracyHint', 'focusPoints', 'summary'],
} as const;

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new GeminiTahsinError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'Layanan AI Tahsin Coach (Gemini) belum dikonfigurasi pada server.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

export async function analyzeRecitationWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  arabicText: string;
  surahName: string;
  ayahNumber: number;
  language: 'id' | 'en' | 'ar';
  mode?: 'live_chunk' | 'final_take';
}): Promise<GeminiTahsinFeedback> {
  const ai = getGeminiClient();

  const langLabel =
    params.language === 'ar'
      ? 'Arabic (العربية)'
      : params.language === 'en'
        ? 'English'
        : 'Bahasa Indonesia';

  const isLiveChunk = params.mode === 'live_chunk';

  const systemInstruction = isLiveChunk
    ? [
        `Fast real-time Qur'an recitation coach inside iqra+. Write summary & tips in ${langLabel}.`,
        `Output compact JSON matching schema: brief heardTranscript, 1 short sentence summary, accuracyHint, and max 2 focusPoints (only if clearly audible).`,
        `Keep reference Arabic words unchanged. No religious rulings. Frame tips gently as practice suggestions. If silent/noisy, return accuracyHint "perlu_latihan" and brief heardTranscript.`,
      ].join('\n')
    : [
        `You are a calm, warm, encouraging Qur'an recitation practice coach ("AI Tahsin Coach") inside iqra+.`,
        `Listen carefully to the learner's audio and compare gently against the target ayah text.`,
        `Respond strictly in JSON matching the schema, writing summary, tips, and practiceTip in ${langLabel}.`,
        `CRITICAL RULES:`,
        `1. Be honest about what you hear. If the audio is silent, noisy, or unrelated speech, set accuracyHint to "perlu_latihan", leave heardTranscript brief, and gently ask the learner to recite closer to the microphone.`,
        `2. NEVER alter the reference Arabic words when naming a target word in focusPoints.`,
        `3. NEVER use religious rulings or harsh verdicts (no "haram", "sinful", "invalid prayer", "sah/batal"). Frame every point gently as a practice suggestion ("perlu dilatih kembali", "try holding slightly longer").`,
        `4. Only mention tajwid rules (mad, ghunnah, harakat, makhraj, kelancaran, kata_terlewat) that are genuinely noticeable in the audio.`,
        `5. Use "kuat" when fluent and accurate, "baik" when mostly clear with minor polish points, and "perlu_latihan" when significant misses, silence, or unclear articulation occurred.`,
        `This is a full recitation take for the target ayah. Give clear, encouraging coaching covering up to 5 focus points only where genuinely audible.`,
      ].join('\n');

  const promptText = isLiveChunk
    ? `Surah: ${params.surahName}:${params.ayahNumber}\nRef: ${params.arabicText}\nReturn compact JSON in ${langLabel}.`
    : [
        `Target Surah: ${params.surahName}, Ayah: ${params.ayahNumber}`,
        `Reference Arabic ayah: ${params.arabicText}`,
        `Listen to the attached audio recording and return your JSON tahsin coaching feedback in ${langLabel}.`,
      ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_TAHSIN_MODEL,
      system_instruction: systemInstruction,
      input: [
        {
          type: 'audio',
          mime_type: params.mimeType,
          data: params.audioBase64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: isLiveChunk ? LIVE_CHUNK_SCHEMA : FEEDBACK_SCHEMA,
      },
      store: false,
    });

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new GeminiTahsinError(
        502,
        'GEMINI_EMPTY_RESPONSE',
        'AI Tahsin Coach tidak mengembalikan respons audio. Silakan coba rekam ulang.'
      );
    }

    const jsonText = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: Partial<GeminiTahsinFeedback>;
    try {
      parsed = JSON.parse(jsonText) as Partial<GeminiTahsinFeedback>;
    } catch {
      throw new GeminiTahsinError(
        502,
        'GEMINI_INVALID_JSON',
        'Format umpan balik AI Tahsin Coach tidak valid. Silakan coba lagi.'
      );
    }

    const accuracyHint: GeminiTahsinFeedback['accuracyHint'] =
      parsed.accuracyHint === 'kuat' || parsed.accuracyHint === 'baik'
        ? parsed.accuracyHint
        : 'perlu_latihan';

    const rawFocus = Array.isArray(parsed.focusPoints) ? (parsed.focusPoints as unknown[]) : [];
    const focusPoints: GeminiTahsinFocusPoint[] = rawFocus
      .filter(
        (p): p is { word: string; aspect?: string; tip: string } =>
          Boolean(
            p &&
              typeof p === 'object' &&
              typeof (p as { word?: unknown }).word === 'string' &&
              typeof (p as { tip?: unknown }).tip === 'string'
          )
      )
      .slice(0, 6)
      .map((p) => ({
        word: p.word.trim().slice(0, 80),
        aspect:
          typeof p.aspect === 'string' && VALID_ASPECTS.has(p.aspect as TahsinFocusAspect)
            ? (p.aspect as TahsinFocusAspect)
            : 'kelancaran',
        tip: p.tip.trim().slice(0, 260),
      }));

    return {
      heardTranscript:
        typeof parsed.heardTranscript === 'string' ? parsed.heardTranscript.trim().slice(0, 600) : '',
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 600)
          : '',
      accuracyHint,
      focusPoints,
      practiceTip:
        typeof parsed.practiceTip === 'string' ? parsed.practiceTip.trim().slice(0, 320) : '',
      provider: 'gemini-helium',
    };
  } catch (err) {
    if (err instanceof GeminiTahsinError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const statusMatch =
      (err as { status?: number })?.status ??
      (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
        ? 429
        : msg.includes('401') || msg.includes('403')
          ? 403
          : msg.includes('400')
            ? 400
            : 502);

    if (statusMatch === 429) {
      throw new GeminiTahsinError(
        429,
        'GEMINI_RATE_LIMIT',
        'Kuota AI Tahsin Coach sedang padat. Tunggu sebentar lalu coba lagi.'
      );
    }
    if (statusMatch === 400) {
      throw new GeminiTahsinError(
        400,
        'GEMINI_BAD_AUDIO',
        'Format audio tidak dapat diproses oleh AI Tahsin Coach. Pastikan mikrofon aktif dan coba rekam ulang.'
      );
    }
    throw new GeminiTahsinError(
      statusMatch >= 400 && statusMatch < 600 ? statusMatch : 502,
      'GEMINI_UPSTREAM_ERROR',
      'Gagal menganalisis bacaan melalui AI Tahsin Coach. Silakan coba lagi.'
    );
  }
}
