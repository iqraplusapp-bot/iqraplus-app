/**
 * Server-side Gemini Tutor for STRUCTURED, validated TajweedFormer assessment events.
 *
 * STRICT NPL-1.3 & ENGINE COMPLIANCE:
 * - Receives ONLY sanitized structured assessment events already produced by
 *   `src/lib/tajweedEngine.ts` (never raw audio, never raw model tensors/log_probs,
 *   never calibration.json text).
 * - NEVER grades, scores, re-evaluates, or invents mistakes.
 * - NEVER issues religious rulings.
 * - Spoken TTS (optional `gemini-3.8-flash-lite-tts` on v1beta) is used strictly for
 *   short tutor coaching commentary in the learner's language — NEVER for reciting
 *   Qur'an verses (authentic verified Qari audio is played client-side instead).
 */
import { GoogleGenAI } from '@google/genai';

export const GEMINI_TUTOR_TEXT_MODEL = 'gemini-helium';
export const GEMINI_TUTOR_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ALLOWED_RULES = new Set(['site', 'madd', 'qalqalah', 'gemination', 'word', 'clean']);
const ALLOWED_CERTAINTIES = new Set(['confirmed']);
const ALLOWED_MODES = new Set(['guided', 'interactive']);
const ALLOWED_LANGUAGES = new Set(['id', 'en', 'ar']);
const ALLOWED_SOURCES = new Set(['tajweedformer', 'nabr', 'tilawa']);

export interface StructuredTutorEventInput {
  surahNumber: number;
  ayahNumber: number;
  wordIndex: number | null;
  wordLabel?: string | null;
  rule: 'site' | 'madd' | 'qalqalah' | 'gemination' | 'word' | 'clean';
  detailLabel: string;
  certainty: 'confirmed';
  expectedCounts?: number[];
  heardCount?: number;
  repeatCount?: number;
}

export interface GeminiTutorVoiceRequest {
  surahName: string;
  language: 'id' | 'en' | 'ar';
  mode: 'guided' | 'interactive';
  wantAudio: boolean;
  events: StructuredTutorEventInput[];
  learnerQuestion?: string;
  source?: 'tajweedformer' | 'nabr' | 'tilawa';
}

export interface GeminiTutorVoiceResponse {
  displayText: string;
  spokenScript: string;
  repeatPrompt: string;
  audioBase64?: string;
  audioMimeType?: string;
  provider: 'gemini-helium' | 'gemini-voice';
}

export class GeminiTutorError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let sharedAi: GoogleGenAI | null = null;
let sharedAiKey = '';
let audioAi: GoogleGenAI | null = null;
let audioAiKey = '';

function requireApiKey(): string {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new GeminiTutorError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'Gemini Voice Tutor is not configured on the server.'
    );
  }
  return apiKey;
}

function getTextClient(apiKey: string): GoogleGenAI {
  if (!sharedAi || sharedAiKey !== apiKey) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    sharedAiKey = apiKey;
  }
  return sharedAi;
}

function getAudioClient(apiKey: string): GoogleGenAI {
  if (!audioAi || audioAiKey !== apiKey) {
    audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    audioAiKey = apiKey;
  }
  return audioAi;
}

const TUTOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    displayText: {
      type: 'string',
      description: 'Concise learner-facing explanation (2-3 short sentences max) in the requested language.',
    },
    spokenScript: {
      type: 'string',
      description: 'Short calm spoken coaching cue (1-2 sentences, no markdown, no Arabic verse recitation).',
    },
    repeatPrompt: {
      type: 'string',
      description: 'One gentle invitation asking the learner to repeat and wait for the next check.',
    },
  },
  required: ['displayText', 'spokenScript', 'repeatPrompt'],
} as const;

export function validateTutorVoiceRequest(raw: unknown): GeminiTutorVoiceRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;

  const rawLang = typeof body.language === 'string' ? body.language : 'id';
  const language: 'id' | 'en' | 'ar' = ALLOWED_LANGUAGES.has(rawLang)
    ? (rawLang as 'id' | 'en' | 'ar')
    : 'id';

  const rawMode = typeof body.mode === 'string' ? body.mode : 'guided';
  if (!ALLOWED_MODES.has(rawMode)) return null;
  const mode = rawMode as 'guided' | 'interactive';

  const surahName =
    typeof body.surahName === 'string' && body.surahName.trim()
      ? body.surahName.trim().slice(0, 80)
      : 'Al-Qur\'an';

  const wantAudio = Boolean(body.wantAudio);
  const rawSource = typeof body.source === 'string' ? body.source : 'tajweedformer';
  const source: 'tajweedformer' | 'nabr' | 'tilawa' = ALLOWED_SOURCES.has(rawSource)
    ? (rawSource as 'tajweedformer' | 'nabr' | 'tilawa')
    : 'tajweedformer';
  const learnerQuestion =
    typeof body.learnerQuestion === 'string' && body.learnerQuestion.trim()
      ? body.learnerQuestion.trim().slice(0, 400)
      : undefined;

  if (!Array.isArray(body.events)) return null;
  const events: StructuredTutorEventInput[] = [];
  for (const item of body.events.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const ev = item as Record<string, unknown>;
    const surahNumber = Number(ev.surahNumber);
    const ayahNumber = Number(ev.ayahNumber);
    const rule = typeof ev.rule === 'string' ? ev.rule : '';
    const certainty = typeof ev.certainty === 'string' ? ev.certainty : '';
    const detailLabel = typeof ev.detailLabel === 'string' ? ev.detailLabel.trim().slice(0, 140) : '';

    if (
      !Number.isInteger(surahNumber) ||
      surahNumber < 1 ||
      surahNumber > 114 ||
      !Number.isInteger(ayahNumber) ||
      ayahNumber < 1 ||
      ayahNumber > 286 ||
      !ALLOWED_RULES.has(rule) ||
      !ALLOWED_CERTAINTIES.has(certainty) ||
      !detailLabel
    ) {
      continue;
    }

    const rawWordIdx = ev.wordIndex;
    const wordIndex =
      typeof rawWordIdx === 'number' && Number.isInteger(rawWordIdx) && rawWordIdx >= 0 && rawWordIdx < 300
        ? rawWordIdx
        : null;

    const wordLabel =
      typeof ev.wordLabel === 'string' && ev.wordLabel.trim()
        ? ev.wordLabel.trim().slice(0, 80)
        : null;

    const expectedCounts = Array.isArray(ev.expectedCounts)
      ? ev.expectedCounts
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n >= 0 && n <= 12)
          .slice(0, 4)
      : undefined;

    const heardCount =
      typeof ev.heardCount === 'number' && Number.isFinite(ev.heardCount) && ev.heardCount >= 0 && ev.heardCount <= 12
        ? ev.heardCount
        : undefined;

    const repeatCount =
      typeof ev.repeatCount === 'number' && Number.isInteger(ev.repeatCount) && ev.repeatCount >= 1 && ev.repeatCount <= 99
        ? ev.repeatCount
        : 1;

    events.push({
      surahNumber,
      ayahNumber,
      wordIndex,
      wordLabel,
      rule: rule as StructuredTutorEventInput['rule'],
      detailLabel,
      certainty: 'confirmed',
      expectedCounts,
      heardCount,
      repeatCount,
    });
  }

  if (events.length === 0 && !learnerQuestion) {
    return null;
  }

  return {
    surahName,
    language,
    mode,
    wantAudio,
    events,
    learnerQuestion,
    source,
  };
}

function getLanguageConfig(language: 'id' | 'en' | 'ar'): { label: string; ttsLocale: string } {
  if (language === 'ar') return { label: 'Arabic (العربية)', ttsLocale: 'ar-SA' };
  if (language === 'en') return { label: 'English', ttsLocale: 'en-US' };
  return { label: 'Bahasa Indonesia', ttsLocale: 'id-ID' };
}

function formatStructuredEvents(events: StructuredTutorEventInput[]): string {
  if (events.length === 0) return '(No confirmed TajweedFormer flags in the active queue.)';
  return events
    .map((ev) => {
      const loc = ev.wordIndex !== null ? `${ev.surahNumber}:${ev.ayahNumber} word ${ev.wordIndex + 1}` : `${ev.surahNumber}:${ev.ayahNumber}`;
      const word = ev.wordLabel ? ` ["${ev.wordLabel}"]` : '';
      const maddInfo =
        ev.expectedCounts && ev.expectedCounts.length > 0 && typeof ev.heardCount === 'number'
          ? ` (expected ${ev.expectedCounts.join('/')} counts, measured ${ev.heardCount})`
          : '';
      const repeatInfo = ev.repeatCount && ev.repeatCount > 1 ? ` (repeated ${ev.repeatCount}x)` : '';
      return `- ${loc}${word} · rule=${ev.rule} · ${ev.detailLabel}${maddInfo}${repeatInfo}`;
    })
    .join('\n');
}

function mapGeminiError(err: unknown): GeminiTutorError {
  if (err instanceof GeminiTutorError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    (err as { status?: number })?.status ??
    (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
      ? 429
      : msg.includes('401') || msg.includes('403') || msg.includes('PERMISSION_DENIED')
        ? 403
        : msg.includes('400')
          ? 400
          : 502);
  if (status === 429) {
    return new GeminiTutorError(429, 'GEMINI_RATE_LIMIT', 'Gemini tutor quota is temporarily busy.');
  }
  if (status === 403) {
    return new GeminiTutorError(403, 'GEMINI_AUTH_ERROR', 'Gemini tutor credentials are unavailable.');
  }
  return new GeminiTutorError(
    status >= 400 && status < 600 ? status : 502,
    'GEMINI_UPSTREAM_ERROR',
    'Gemini tutor could not generate guidance right now.'
  );
}

export async function generateGeminiTutorCoaching(
  req: GeminiTutorVoiceRequest
): Promise<GeminiTutorVoiceResponse> {
  const apiKey = requireApiKey();
  const { label: langLabel, ttsLocale } = getLanguageConfig(req.language);
  const ai = getTextClient(apiKey);

  const engineName =
    req.source === 'nabr'
      ? 'Nabr Live'
      : req.source === 'tilawa'
        ? 'Tilawa (Offline)'
        : 'TajweedFormer';
  const systemInstruction = [
    `You are a warm, calm, encouraging Quran recitation tutor / Ustadz (AI Tutor · Gemini) inside iqra+.`,
    `Language: ${langLabel}.`,
    `Mode: ${req.mode}.`,
    `Authoritative backend assessor: ${engineName}.`,
    `STRICT RULES:`,
    `1. ONLY review and explain the confirmed structured ${engineName} events provided below. NEVER invent new mistakes, NEVER independently grade or score the learner's recitation, and NEVER claim an unflagged word was wrong.`,
    `2. NEVER use religious ruling wording (no "haram", "sinful", "invalid", "sah/batal"). Frame tips gently as practice cues.`,
    `3. NEVER recite or alter Qur'an Arabic verses in spokenScript; refer learners to the verified Qari audio button when an example is helpful.`,
    `4. In displayText, write a concise warm Ustadz-style recitation review (2-3 sentences): appreciate the effort, highlight the key confirmed note (if any), and share one practical next-step drill.`,
    `5. Keep spokenScript short (1-2 calm sentences, plain text, no markdown, no bullet lists, no technical LLR numbers).`,
    `6. In repeatPrompt, gently ask the learner to try the spot again (or continue calmly to the next ayah on a clean take) and wait for the next ${engineName} check.`,
    `7. If rule is "clean", offer warm Ustadz-style appreciation noting ${engineName} found no flagged spots, plus one gentle steady-breathing, tempo, or Qari-listening habit.`,
  ].join('\n');

  const promptParts = [
    `Surah: ${req.surahName}`,
    `Confirmed structured events from ${engineName}:`,
    formatStructuredEvents(req.events),
  ];
  if (req.learnerQuestion) {
    promptParts.push(`Learner question: ${req.learnerQuestion}`);
  }
  promptParts.push(`Respond strictly in JSON matching the schema.`);

  let parsed: { displayText?: string; spokenScript?: string; repeatPrompt?: string };
  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_TUTOR_TEXT_MODEL,
      system_instruction: systemInstruction,
      input: promptParts.join('\n'),
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: TUTOR_RESPONSE_SCHEMA,
      },
      store: false,
    });

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new GeminiTutorError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini tutor returned an empty response.');
    }
    const cleanJson = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    parsed = JSON.parse(cleanJson) as typeof parsed;
  } catch (err) {
    throw mapGeminiError(err);
  }

  const displayText = typeof parsed.displayText === 'string' ? parsed.displayText.trim().slice(0, 700) : '';
  const spokenScript = typeof parsed.spokenScript === 'string' ? parsed.spokenScript.trim().slice(0, 320) : '';
  const repeatPrompt = typeof parsed.repeatPrompt === 'string' ? parsed.repeatPrompt.trim().slice(0, 220) : '';

  if (!displayText) {
    throw new GeminiTutorError(502, 'GEMINI_INVALID_RESPONSE', 'Gemini tutor response was incomplete.');
  }

  // Optional spoken commentary TTS (never Qur'an verse recitation; graceful text-only if TTS fails)
  if (req.wantAudio && spokenScript) {
    try {
      const ttsClient = getAudioClient(apiKey);
      const ttsInteraction = await ttsClient.interactions.create({
        model: GEMINI_TUTOR_TTS_MODEL,
        input: [
          {
            type: 'text',
            text: spokenScript,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, calm, gentle teacher giving a brief practice cue',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: ttsLocale,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audioData = ttsInteraction.output_audio?.data;
      if (audioData) {
        return {
          displayText,
          spokenScript,
          repeatPrompt,
          audioBase64: audioData,
          audioMimeType: ttsInteraction.output_audio?.mime_type || 'audio/wav',
          provider: 'gemini-voice',
        };
      }
    } catch {
      // Never fabricate audio; fall through cleanly to Gemini text-only response.
    }
  }

  return {
    displayText,
    spokenScript,
    repeatPrompt,
    provider: 'gemini-helium',
  };
}
