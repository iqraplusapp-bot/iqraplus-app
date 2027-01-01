/**
 * Real-Time AI Tahsin Feedback Orchestrator
 *
 * Connects:
 *   TajweedFormer V4.1.2 -> tajweedEngine.ts -> Feedback Orchestrator
 *     -> Mushaf Visual Feedback (immediate, synchronous)
 *     -> Gemini Voice Tutor (structured events only, pause-gated, fallback to OpenRouter text)
 *
 * STRICT COMPLIANCE WITH QURAN LAB NPL-1.3 & AGENTS.md:
 * - Never invents, modifies, or overrides acoustic assessment results.
 * - Never passes raw TajweedFormer tensors (log_probs, inter1_log_probs, timing_log_probs,
 *   attr_qalqalah, gem) or calibration.json text to any LLM.
 * - Never interrupts recitation for provisional or uncertain findings.
 * - Never fabricates a voice correction when Gemini is unavailable.
 * - Always exposes verified human Qari audio URLs for Qur'an pronunciation examples.
 */
import type { EngineResult } from './tajweedEngine';
import type { NabrWordHighlightState } from './nabrTracker';
import type { TilawaWordHighlightState } from './tilawaClient';
import type { AppLanguage } from './i18n';
import { getVerifiedAyahAudioUrls } from './qariAudio';

export type FeedbackPolicyMode = 'silent' | 'guided' | 'interactive';
export type AssessmentCertainty = 'provisional' | 'uncertain' | 'confirmed';
export type AssessmentRule = 'site' | 'madd' | 'qalqalah' | 'gemination' | 'word' | 'clean';
export type OrchestratorStatus = 'idle' | 'listening' | 'paused' | 'cancelled' | 'error';

export interface NormalizedAssessmentEvent {
  id: string;
  dedupeKey: string;
  sessionId: string;
  timestampMs: number;
  surahNumber: number;
  ayahNumber: number;
  /** 0-based word index within the target ayah, or null for whole-ayah events. */
  wordIndex: number | null;
  /** Optional untouched Arabic word label from the reference mushaf text. */
  wordLabel: string | null;
  rule: AssessmentRule;
  siteClass?: string;
  detailLabel: string;
  expectedCounts?: number[];
  heardCount?: number;
  ratio?: number | null;
  fusedScore?: number;
  probability?: number;
  certainty: AssessmentCertainty;
  isValidated: boolean;
  /** Lower number = higher priority (1 = word/site, 2 = madd, 3 = qalqalah/gemination, 5 = clean). */
  priority: number;
  repeatCount: number;
  /** Verified human Qari MP3 URLs for pronunciation examples (never synthetic TTS). */
  exampleAudioUrls: string[];
  source: 'tajweedformer' | 'nabr' | 'tilawa';
}

export interface VisualWordFeedback {
  surahNumber: number;
  ayahNumber: number;
  wordIndex: number;
  status: 'review' | 'uncertain' | 'confirmed';
  rule: AssessmentRule;
  label: string;
  repeatCount: number;
  eventId: string;
}

export interface TutorFeedbackPayload {
  eventId: string;
  dedupeKey: string;
  text: string;
  repeatPrompt: string;
  audioBase64?: string;
  audioMimeType?: string;
  exampleAudioUrls: string[];
  provider: 'gemini-voice' | 'gemini-helium' | 'openrouter-fallback';
  spokenAllowed: boolean;
  isFallback: boolean;
  mode: FeedbackPolicyMode;
  createdAtMs: number;
}

export interface OrchestratorSnapshot {
  sessionId: string;
  status: OrchestratorStatus;
  mode: FeedbackPolicyMode;
  language: AppLanguage;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  isReciting: boolean;
  inNaturalPause: boolean;
  events: NormalizedAssessmentEvent[];
  /** Keyed by `${surahNumber}:${ayahNumber}:${wordIndex}` for instant Mushaf lookup. */
  visualHighlights: Record<string, VisualWordFeedback>;
  queueSize: number;
  tutorInFlight: boolean;
  activeTutorResponse: TutorFeedbackPayload | null;
  awaitingRepeatForKey: string | null;
  fallbackUsed: boolean;
  lastError: string | null;
}

export interface TutorAudioPlayer {
  play(base64: string, mimeType: string): Promise<void>;
  stop(): void;
}

export interface OrchestratorOptions {
  mode?: FeedbackPolicyMode;
  language?: AppLanguage;
  surahNumber: number;
  surahName?: string;
  ayahNumber: number;
  dedupeCooldownMs?: number;
  maxQueueSize?: number;
  voiceEnabled?: boolean;
  tutorVoiceEndpoint?: string;
  tutorFallbackEndpoint?: string;
  fetchImpl?: typeof fetch;
  audioPlayer?: TutorAudioPlayer;
  now?: () => number;
  getExampleAudioUrls?: (surahNumber: number, ayahNumber: number) => string[];
  onStateChange?: (snapshot: OrchestratorSnapshot) => void;
  onTutorResponse?: (payload: TutorFeedbackPayload) => void;
}

const RULE_PRIORITY: Record<AssessmentRule, number> = {
  word: 1,
  site: 1,
  madd: 2,
  qalqalah: 3,
  gemination: 3,
  clean: 5,
};

function makeDedupeKey(
  surahNumber: number,
  ayahNumber: number,
  wordIndex: number | null,
  rule: AssessmentRule,
  detailLabel: string
): string {
  const wordPart = wordIndex === null ? 'all' : String(wordIndex);
  const cleanDetail = detailLabel.trim().toLowerCase().slice(0, 64);
  return `${surahNumber}:${ayahNumber}:${wordPart}:${rule}:${cleanDetail}`;
}

function makeSessionId(nowMs: number): string {
  return `tf_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isValidLocation(surahNumber: number, ayahNumber: number): boolean {
  return (
    Number.isInteger(surahNumber) &&
    surahNumber >= 1 &&
    surahNumber <= 114 &&
    Number.isInteger(ayahNumber) &&
    ayahNumber >= 1 &&
    ayahNumber <= 286
  );
}

function formatFallbackFlagsSummary(events: NormalizedAssessmentEvent[]): string {
  const lines: string[] = [];
  for (const ev of events) {
    if (ev.rule === 'clean') continue;
    const loc = ev.wordIndex !== null ? `Word ${ev.wordIndex + 1}` : 'Ayah';
    if (ev.rule === 'madd' && ev.expectedCounts && typeof ev.heardCount === 'number') {
      lines.push(
        `- ${loc}: madd (${ev.detailLabel}) expected ${ev.expectedCounts.join('/')} counts, heard ${ev.heardCount} counts`
      );
    } else if (ev.rule === 'qalqalah' && typeof ev.probability === 'number') {
      lines.push(`- ${loc}: qalqalah site p_burst=${ev.probability.toFixed(2)}`);
    } else if (ev.rule === 'gemination' && typeof ev.probability === 'number') {
      lines.push(`- ${loc}: gemination site p_held=${ev.probability.toFixed(2)}`);
    } else {
      const scoreText = typeof ev.fusedScore === 'number' ? `, fused LLR ${ev.fusedScore.toFixed(2)}` : '';
      lines.push(`- ${loc}: ${ev.rule} (${ev.detailLabel}${scoreText})`);
    }
  }
  return lines.length > 0 ? lines.join('\n') : '(No spots were flagged under the strict preset.)';
}

function createBrowserAudioPlayer(): TutorAudioPlayer {
  let activeAudio: HTMLAudioElement | null = null;
  return {
    async play(base64: string, mimeType: string): Promise<void> {
      if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
      if (activeAudio) {
        activeAudio.pause();
        activeAudio = null;
      }
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      activeAudio = audio;
      await new Promise<void>((resolve) => {
        audio.onended = () => {
          if (activeAudio === audio) activeAudio = null;
          resolve();
        };
        audio.onerror = () => {
          if (activeAudio === audio) activeAudio = null;
          resolve();
        };
        audio.play().catch(() => {
          if (activeAudio === audio) activeAudio = null;
          resolve();
        });
      });
    },
    stop(): void {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.currentTime = 0;
        activeAudio = null;
      }
    },
  };
}

/**
 * Pure converter turning a validated `EngineResult` from `src/lib/tajweedEngine.ts`
 * into normalized structured assessment events. Never strips or alters source words
 * and never invents findings when flags are empty.
 */
export function buildAssessmentEventsFromEngineResult(params: {
  result: EngineResult;
  sessionId: string;
  surahNumber: number;
  ayahNumber: number;
  ayahWords?: string[];
  nowMs?: number;
  exampleAudioUrls?: string[];
}): NormalizedAssessmentEvent[] {
  const { result, sessionId, surahNumber, ayahNumber, ayahWords, nowMs = Date.now() } = params;
  if (!isValidLocation(surahNumber, ayahNumber)) return [];

  const exampleAudioUrls =
    params.exampleAudioUrls ??
    (typeof window !== 'undefined' ? getVerifiedAyahAudioUrls(surahNumber, ayahNumber) : []);

  const events: NormalizedAssessmentEvent[] = [];
  let seq = 0;
  const nextId = () => `${sessionId}_${nowMs}_${seq++}`;
  const getWordLabel = (idx: number): string | null => {
    if (!ayahWords || idx < 0 || idx >= ayahWords.length) return null;
    const raw = ayahWords[idx]?.trim();
    return raw ? raw : null;
  };

  for (const f of result.activeSiteFlags) {
    if (!Number.isFinite(f.word) || f.word < 0) continue;
    const detailLabel = `${f.siteClass} (${f.label})`;
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, f.word, 'site', detailLabel),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: f.word,
      wordLabel: getWordLabel(f.word),
      rule: 'site',
      siteClass: f.siteClass,
      detailLabel,
      fusedScore: Number.isFinite(f.fused) ? f.fused : undefined,
      certainty: f.isValidated ? 'confirmed' : 'uncertain',
      isValidated: Boolean(f.isValidated),
      priority: RULE_PRIORITY.site,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  for (const f of result.activeMaddFlags) {
    if (!Number.isFinite(f.word) || f.word < 0) continue;
    const detailLabel = f.maddClass || 'madd';
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, f.word, 'madd', detailLabel),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: f.word,
      wordLabel: getWordLabel(f.word),
      rule: 'madd',
      detailLabel,
      expectedCounts: Array.isArray(f.expected) ? f.expected.filter(Number.isFinite) : undefined,
      heardCount: Number.isFinite(f.heardCount) ? f.heardCount : undefined,
      ratio: f.ratio,
      certainty: f.isValidated ? 'confirmed' : 'uncertain',
      isValidated: Boolean(f.isValidated),
      priority: RULE_PRIORITY.madd,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  for (const f of result.activeQalqalahFlags) {
    if (!Number.isFinite(f.word) || f.word < 0) continue;
    const detailLabel = 'qalqalah';
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, f.word, 'qalqalah', detailLabel),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: f.word,
      wordLabel: getWordLabel(f.word),
      rule: 'qalqalah',
      detailLabel,
      probability: Number.isFinite(f.pBurst) ? f.pBurst : undefined,
      certainty: f.isValidated ? 'confirmed' : 'uncertain',
      isValidated: Boolean(f.isValidated),
      priority: RULE_PRIORITY.qalqalah,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  for (const f of result.activeGeminationFlags) {
    if (!Number.isFinite(f.word) || f.word < 0) continue;
    const detailLabel = 'gemination';
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, f.word, 'gemination', detailLabel),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: f.word,
      wordLabel: getWordLabel(f.word),
      rule: 'gemination',
      detailLabel,
      probability: Number.isFinite(f.pHeld) ? f.pHeld : undefined,
      certainty: f.isValidated ? 'confirmed' : 'uncertain',
      isValidated: Boolean(f.isValidated),
      priority: RULE_PRIORITY.gemination,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  for (const f of result.activeWordFlags) {
    if (!Number.isFinite(f.word) || f.word < 0) continue;
    const detailLabel = f.label || f.cls || 'word';
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, f.word, 'word', detailLabel),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: f.word,
      wordLabel: getWordLabel(f.word),
      rule: 'word',
      detailLabel,
      fusedScore: Number.isFinite(f.fused) ? f.fused : undefined,
      certainty: f.isValidated ? 'confirmed' : 'uncertain',
      isValidated: Boolean(f.isValidated),
      priority: RULE_PRIORITY.word,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  if (events.length === 0) {
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(surahNumber, ayahNumber, null, 'clean', 'no_flags'),
      sessionId,
      timestampMs: nowMs,
      surahNumber,
      ayahNumber,
      wordIndex: null,
      wordLabel: null,
      rule: 'clean',
      detailLabel: 'No spots flagged under the strict preset.',
      certainty: 'confirmed',
      isValidated: true,
      priority: RULE_PRIORITY.clean,
      repeatCount: 1,
      exampleAudioUrls,
      source: 'tajweedformer',
    });
  }

  return events;
}

/**
 * Pure converter turning authoritative Nabr Live Pro assessments into normalized
 * structured events for AI Coach · Gemini. Never invents mistakes when none were reported.
 */
export function buildAssessmentEventsFromNabrState(params: {
  state: NabrWordHighlightState;
  sessionId: string;
  resolveWordLabel?: (surahNumber: number, ayahNumber: number, zeroBasedWordIndex: number) => string | null;
  nowMs?: number;
  getExampleAudioUrls?: (surahNumber: number, ayahNumber: number) => string[];
  /** True when the learner ended the take manually so clean partial reads still receive a Gemini tutor review. */
  sessionEnded?: boolean;
}): NormalizedAssessmentEvent[] {
  const {
    state,
    sessionId,
    resolveWordLabel,
    nowMs = Date.now(),
    getExampleAudioUrls,
    sessionEnded = false,
  } = params;
  const audioFor = (s: number, a: number) =>
    getExampleAudioUrls
      ? getExampleAudioUrls(s, a)
      : typeof window !== 'undefined'
        ? getVerifiedAyahAudioUrls(s, a)
        : [];

  const events: NormalizedAssessmentEvent[] = [];
  let seq = 0;
  const nextId = () => `${sessionId}_nb_${nowMs}_${seq++}`;

  for (const m of state.mistakes) {
    if (!isValidLocation(m.chapter, m.verse)) continue;
    const wordIdx = Math.max(0, m.word - 1);
    const detail = (m.message || `${m.kind}${m.errorCode ? ` (${m.errorCode})` : ''}`).trim().slice(0, 140);
    const low = `${m.errorCode ?? ''} ${detail}`.toLowerCase();
    const rule: AssessmentRule =
      m.kind === 'letter'
        ? 'site'
        : m.kind === 'substitution'
          ? 'word'
          : low.includes('madd') || low.includes('mad') || low.includes('elong')
            ? 'madd'
            : low.includes('qalqalah')
              ? 'qalqalah'
              : low.includes('ghunnah') || low.includes('shadd') || low.includes('idgham') || low.includes('ikhfa')
                ? 'gemination'
                : 'site';

    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(m.chapter, m.verse, wordIdx, rule, `${m.kind}:${detail}`),
      sessionId,
      timestampMs: nowMs,
      surahNumber: m.chapter,
      ayahNumber: m.verse,
      wordIndex: wordIdx,
      wordLabel: resolveWordLabel?.(m.chapter, m.verse, wordIdx) ?? null,
      rule,
      siteClass: m.errorCode ?? m.kind,
      detailLabel: detail,
      certainty: 'confirmed',
      isValidated: true,
      priority: RULE_PRIORITY[rule],
      repeatCount: 1,
      exampleAudioUrls: audioFor(m.chapter, m.verse),
      source: 'nabr',
    });
  }

  for (const skippedKey of state.skippedKeys) {
    const parts = skippedKey.split(':').map(Number);
    if (parts.length !== 3 || !parts.every((n) => Number.isFinite(n) && n > 0)) continue;
    const [ch, v, w] = parts;
    if (!isValidLocation(ch, v)) continue;
    const wordIdx = Math.max(0, w - 1);
    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(ch, v, wordIdx, 'word', 'skipped_word'),
      sessionId,
      timestampMs: nowMs,
      surahNumber: ch,
      ayahNumber: v,
      wordIndex: wordIdx,
      wordLabel: resolveWordLabel?.(ch, v, wordIdx) ?? null,
      rule: 'word',
      siteClass: 'skipped',
      detailLabel: 'Skipped word reported by Nabr Live',
      certainty: 'confirmed',
      isValidated: true,
      priority: RULE_PRIORITY.word,
      repeatCount: 1,
      exampleAudioUrls: audioFor(ch, v),
      source: 'nabr',
    });
  }

  if (events.length === 0 && (state.surahFinished || sessionEnded) && state.confirmedKeys.size > 0) {
    const anchorSurah = state.position?.chapter ?? state.surahNumber;
    const anchorAyah = state.position?.verse ?? state.startAyah;
    if (isValidLocation(anchorSurah, anchorAyah)) {
      events.push({
        id: nextId(),
        dedupeKey: makeDedupeKey(
          anchorSurah,
          anchorAyah,
          null,
          'clean',
          state.surahFinished ? 'nabr_surah_complete' : 'nabr_session_end'
        ),
        sessionId,
        timestampMs: nowMs,
        surahNumber: anchorSurah,
        ayahNumber: anchorAyah,
        wordIndex: null,
        wordLabel: null,
        rule: 'clean',
        detailLabel: state.surahFinished
          ? 'No mistakes or skipped words reported by Nabr Live (surah complete).'
          : `No mistakes or skipped words reported by Nabr Live (${state.confirmedKeys.size} words confirmed).`,
        certainty: 'confirmed',
        isValidated: true,
        priority: RULE_PRIORITY.clean,
        repeatCount: 1,
        exampleAudioUrls: audioFor(anchorSurah, anchorAyah),
        source: 'nabr',
      });
    }
  }

  return events;
}

/**
 * Pure converter turning confirmed Tilawa v6 offline assessments into normalized
 * structured events for Ustadz AI · Gemini review. Never invents mistakes and skips
 * provisional `due` omissions when building confirmed tutor cues.
 */
export function buildAssessmentEventsFromTilawaState(params: {
  state: TilawaWordHighlightState;
  sessionId: string;
  resolveWordLabel?: (surahNumber: number, ayahNumber: number, zeroBasedWordIndex: number) => string | null;
  nowMs?: number;
  getExampleAudioUrls?: (surahNumber: number, ayahNumber: number) => string[];
  sessionEnded?: boolean;
}): NormalizedAssessmentEvent[] {
  const {
    state,
    sessionId,
    resolveWordLabel,
    nowMs = Date.now(),
    getExampleAudioUrls,
    sessionEnded = false,
  } = params;
  const audioFor = (s: number, a: number) =>
    getExampleAudioUrls
      ? getExampleAudioUrls(s, a)
      : typeof window !== 'undefined'
        ? getVerifiedAyahAudioUrls(s, a)
        : [];

  const events: NormalizedAssessmentEvent[] = [];
  let seq = 0;
  const nextId = () => `${sessionId}_tl_${nowMs}_${seq++}`;

  for (const m of state.mistakes) {
    if (m.provisionalDue) continue;
    if (!isValidLocation(m.surah, m.ayah)) continue;
    const wordIdx = Math.max(0, m.word - 1);
    const rule: AssessmentRule =
      m.errorClass === 'madd_natural' || m.errorClass === 'long_vowel' || m.errorClass === 'vowel_length'
        ? 'madd'
        : m.errorClass === 'qalqalah'
          ? 'qalqalah'
          : m.errorClass === 'ghunna' || m.errorClass === 'missing_shadda'
            ? 'gemination'
            : m.errorClass === 'wrong_word' || m.errorClass === 'omitted_word' || m.errorClass === 'added_word' || m.errorClass === 'skipped_passage'
              ? 'word'
              : 'site';

    events.push({
      id: nextId(),
      dedupeKey: makeDedupeKey(m.surah, m.ayah, wordIdx, rule, `${m.errorClass}:${m.message}`),
      sessionId,
      timestampMs: nowMs,
      surahNumber: m.surah,
      ayahNumber: m.ayah,
      wordIndex: wordIdx,
      wordLabel: resolveWordLabel?.(m.surah, m.ayah, wordIdx) ?? null,
      rule,
      siteClass: m.errorClass,
      detailLabel: m.message.slice(0, 140),
      expectedCounts: m.madd ? [m.madd.expected.min, m.madd.expected.max] : undefined,
      heardCount: m.madd ? Math.round(m.madd.held * 10) / 10 : undefined,
      certainty: 'confirmed',
      isValidated: true,
      priority: RULE_PRIORITY[rule],
      repeatCount: 1,
      exampleAudioUrls: audioFor(m.surah, m.ayah),
      source: 'tilawa',
    });
  }

  if (events.length === 0 && sessionEnded && state.confirmedKeys.size > 0) {
    const anchorSurah = state.position?.surah ?? state.surahNumber;
    const anchorAyah = state.position?.ayah ?? state.startAyah;
    if (isValidLocation(anchorSurah, anchorAyah)) {
      events.push({
        id: nextId(),
        dedupeKey: makeDedupeKey(anchorSurah, anchorAyah, null, 'clean', 'tilawa_session_end'),
        sessionId,
        timestampMs: nowMs,
        surahNumber: anchorSurah,
        ayahNumber: anchorAyah,
        wordIndex: null,
        wordLabel: null,
        rule: 'clean',
        detailLabel: `No mistakes or skipped words reported by Tilawa Offline (${state.confirmedKeys.size} words tracked).`,
        certainty: 'confirmed',
        isValidated: true,
        priority: RULE_PRIORITY.clean,
        repeatCount: 1,
        exampleAudioUrls: audioFor(anchorSurah, anchorAyah),
        source: 'tilawa',
      });
    }
  }

  return events;
}

export class TahsinFeedbackOrchestrator {
  private sessionId: string;
  private status: OrchestratorStatus = 'idle';
  private mode: FeedbackPolicyMode;
  private language: AppLanguage;
  private surahNumber: number;
  private surahName: string;
  private ayahNumber: number;
  private readonly dedupeCooldownMs: number;
  private readonly maxQueueSize: number;
  private voiceEnabled: boolean;
  private readonly tutorVoiceEndpoint: string;
  private readonly tutorFallbackEndpoint: string;
  private readonly fetchImpl: typeof fetch;
  private readonly audioPlayer: TutorAudioPlayer;
  private readonly now: () => number;
  private readonly getExampleAudioUrls: (surahNumber: number, ayahNumber: number) => string[];
  private readonly onStateChange?: (snapshot: OrchestratorSnapshot) => void;
  private readonly onTutorResponse?: (payload: TutorFeedbackPayload) => void;

  private isReciting = false;
  private inNaturalPause = false;
  private events: NormalizedAssessmentEvent[] = [];
  private visualHighlights: Record<string, VisualWordFeedback> = {};
  private queue: NormalizedAssessmentEvent[] = [];
  private dedupeState = new Map<string, { lastSeenMs: number; repeatCount: number }>();

  private activeAbort: AbortController | null = null;
  private tutorInFlight = false;
  private activeTutorResponse: TutorFeedbackPayload | null = null;
  private awaitingRepeatForKey: string | null = null;
  private fallbackUsed = false;
  private lastError: string | null = null;
  private destroyed = false;

  constructor(opts: OrchestratorOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.sessionId = makeSessionId(this.now());
    this.mode = opts.mode ?? 'guided';
    this.language = opts.language ?? 'id';
    this.surahNumber = opts.surahNumber;
    this.surahName = opts.surahName ?? `Surah ${opts.surahNumber}`;
    this.ayahNumber = opts.ayahNumber;
    this.dedupeCooldownMs = opts.dedupeCooldownMs ?? 8000;
    this.maxQueueSize = Math.max(1, opts.maxQueueSize ?? 12);
    this.voiceEnabled = opts.voiceEnabled ?? true;
    this.tutorVoiceEndpoint = opts.tutorVoiceEndpoint ?? '/api/ai/tutor-voice';
    this.tutorFallbackEndpoint = opts.tutorFallbackEndpoint ?? '/api/ai/tutor';
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    this.audioPlayer = opts.audioPlayer ?? createBrowserAudioPlayer();
    this.getExampleAudioUrls =
      opts.getExampleAudioUrls ??
      ((s, a) => (typeof window !== 'undefined' ? getVerifiedAyahAudioUrls(s, a) : []));
    this.onStateChange = opts.onStateChange;
    this.onTutorResponse = opts.onTutorResponse;
  }

  public startSession(surahNumber?: number, ayahNumber?: number, surahName?: string): void {
    if (this.destroyed) return;
    if (typeof surahNumber === 'number' && typeof ayahNumber === 'number') {
      if (isValidLocation(surahNumber, ayahNumber)) {
        this.surahNumber = surahNumber;
        this.ayahNumber = ayahNumber;
      }
    }
    if (surahName) this.surahName = surahName;
    this.abortActiveTutor();
    this.sessionId = makeSessionId(this.now());
    this.status = 'listening';
    this.isReciting = true;
    this.inNaturalPause = false;
    this.events = [];
    this.visualHighlights = {};
    this.queue = [];
    this.dedupeState.clear();
    this.activeTutorResponse = null;
    this.awaitingRepeatForKey = null;
    this.fallbackUsed = false;
    this.lastError = null;
    this.emitSnapshot();
  }

  public setMode(mode: FeedbackPolicyMode): void {
    if (this.destroyed || this.mode === mode) return;
    this.mode = mode;
    if (mode === 'silent') {
      this.abortActiveTutor();
    }
    this.emitSnapshot();
    void this.maybeDrainQueue();
  }

  public setLanguage(language: AppLanguage): void {
    if (this.destroyed || this.language === language) return;
    this.language = language;
    this.emitSnapshot();
  }

  public setVoiceEnabled(enabled: boolean): void {
    if (this.destroyed) return;
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.audioPlayer.stop();
    }
  }

  public setContext(surahNumber: number, ayahNumber: number, surahName?: string): void {
    if (this.destroyed || !isValidLocation(surahNumber, ayahNumber)) return;
    const changed = this.surahNumber !== surahNumber || this.ayahNumber !== ayahNumber;
    this.surahNumber = surahNumber;
    this.ayahNumber = ayahNumber;
    if (surahName) this.surahName = surahName;
    if (changed) {
      this.abortActiveTutor();
      this.queue = [];
      this.visualHighlights = {};
      this.awaitingRepeatForKey = null;
    }
    this.emitSnapshot();
  }

  public setReciting(isReciting: boolean): void {
    if (this.destroyed) return;
    this.isReciting = isReciting;
    if (isReciting) {
      this.inNaturalPause = false;
      this.status = 'listening';
      this.audioPlayer.stop();
    }
    this.emitSnapshot();
  }

  /**
   * Called when TajweedFormer detects silence / natural end-of-ayah pause.
   * Only in a natural pause may GUIDED mode speak a confirmed finding.
   */
  public setNaturalPause(inPause: boolean): void {
    if (this.destroyed) return;
    this.inNaturalPause = inPause;
    if (inPause) {
      this.isReciting = false;
      if (this.status === 'listening') {
        this.status = 'paused';
      }
    }
    this.emitSnapshot();
    if (inPause) {
      void this.maybeDrainQueue();
    }
  }

  /**
   * Handles unexpected mic interruption (tab hidden, permission revoked, Bluetooth disconnect).
   * Stops active audio and cancels any in-flight tutor call while keeping Mushaf highlights visible.
   */
  public handleMicInterruption(reason?: string): void {
    if (this.destroyed) return;
    this.abortActiveTutor();
    this.isReciting = false;
    this.inNaturalPause = false;
    this.status = 'paused';
    this.lastError = reason ?? 'Microphone interrupted. Mushaf highlights remain visible.';
    this.emitSnapshot();
  }

  /**
   * Ingest a validated `EngineResult` straight from `src/lib/tajweedEngine.ts`.
   * Immediately updates Mushaf visual highlights before any async tutor call.
   */
  public ingestEngineResult(params: {
    result: EngineResult;
    surahNumber: number;
    ayahNumber: number;
    surahName?: string;
    ayahWords?: string[];
  }): NormalizedAssessmentEvent[] {
    if (this.destroyed || this.status === 'cancelled') return [];
    if (params.surahName) this.surahName = params.surahName;
    const rawEvents = buildAssessmentEventsFromEngineResult({
      result: params.result,
      sessionId: this.sessionId,
      surahNumber: params.surahNumber,
      ayahNumber: params.ayahNumber,
      ayahWords: params.ayahWords,
      nowMs: this.now(),
      exampleAudioUrls: this.getExampleAudioUrls(params.surahNumber, params.ayahNumber),
    });
    return this.ingestEvents(rawEvents);
  }

  /**
   * Ingest live authoritative assessments from Nabr Live (Pro) so AI Coach · Gemini
   * can explain Nabr's confirmed mistakes/skips in real time without re-judging audio.
   */
  public ingestNabrState(params: {
    state: NabrWordHighlightState;
    surahName?: string;
    resolveWordLabel?: (surahNumber: number, ayahNumber: number, zeroBasedWordIndex: number) => string | null;
    sessionEnded?: boolean;
  }): NormalizedAssessmentEvent[] {
    if (this.destroyed || this.status === 'cancelled') return [];
    if (params.surahName) this.surahName = params.surahName;
    const rawEvents = buildAssessmentEventsFromNabrState({
      state: params.state,
      sessionId: this.sessionId,
      resolveWordLabel: params.resolveWordLabel,
      nowMs: this.now(),
      getExampleAudioUrls: this.getExampleAudioUrls,
      sessionEnded: params.sessionEnded,
    });
    if (rawEvents.length === 0) return [];
    return this.ingestEvents(rawEvents);
  }

  /**
   * Ingest confirmed assessments from Tilawa v6 (offline WASM) so Ustadz AI · Gemini
   * can provide warm end-of-take explanations without re-judging audio.
   */
  public ingestTilawaState(params: {
    state: TilawaWordHighlightState;
    surahName?: string;
    resolveWordLabel?: (surahNumber: number, ayahNumber: number, zeroBasedWordIndex: number) => string | null;
    sessionEnded?: boolean;
  }): NormalizedAssessmentEvent[] {
    if (this.destroyed || this.status === 'cancelled') return [];
    if (params.surahName) this.surahName = params.surahName;
    const rawEvents = buildAssessmentEventsFromTilawaState({
      state: params.state,
      sessionId: this.sessionId,
      resolveWordLabel: params.resolveWordLabel,
      nowMs: this.now(),
      getExampleAudioUrls: this.getExampleAudioUrls,
      sessionEnded: params.sessionEnded,
    });
    if (rawEvents.length === 0) return [];
    return this.ingestEvents(rawEvents);
  }

  /**
   * Ingest pre-normalized structured assessment events (e.g. streaming provisional events
   * or unit-test fixtures). Strictly rejects malformed inputs and never invents findings.
   */
  public ingestEvents(rawEvents: NormalizedAssessmentEvent[]): NormalizedAssessmentEvent[] {
    if (this.destroyed || this.status === 'cancelled') return [];
    const accepted: NormalizedAssessmentEvent[] = [];
    const ts = this.now();

    for (const candidate of rawEvents) {
      const normalized = this.validateAndNormalize(candidate, ts);
      if (!normalized) continue;

      // Resolve repeat-tracking if a fresh confirmed event arrives for the word being practiced
      if (
        this.awaitingRepeatForKey &&
        normalized.certainty === 'confirmed' &&
        (normalized.rule === 'clean' || normalized.dedupeKey !== this.awaitingRepeatForKey)
      ) {
        if (
          normalized.rule === 'clean' &&
          normalized.surahNumber === this.surahNumber &&
          normalized.ayahNumber === this.ayahNumber
        ) {
          this.awaitingRepeatForKey = null;
        }
      }

      // Deduplicate repeated events within cooldown window
      const prev = this.dedupeState.get(normalized.dedupeKey);
      if (prev && ts - prev.lastSeenMs < this.dedupeCooldownMs) {
        prev.repeatCount += 1;
        prev.lastSeenMs = ts;
        const existingIdx = this.events.findIndex((e) => e.dedupeKey === normalized.dedupeKey);
        if (existingIdx >= 0) {
          this.events[existingIdx] = {
            ...this.events[existingIdx],
            repeatCount: prev.repeatCount,
            timestampMs: ts,
          };
        }
        this.updateVisualHighlight({ ...normalized, repeatCount: prev.repeatCount });
        continue;
      }

      const nextRepeat = prev ? prev.repeatCount + 1 : normalized.repeatCount;
      this.dedupeState.set(normalized.dedupeKey, { lastSeenMs: ts, repeatCount: nextRepeat });
      const finalEvent: NormalizedAssessmentEvent = {
        ...normalized,
        repeatCount: nextRepeat,
        timestampMs: ts,
      };

      this.events.push(finalEvent);
      if (this.events.length > 60) {
        this.events = this.events.slice(-60);
      }

      // Always update Mushaf visual highlights immediately (even for uncertain/provisional findings)
      this.updateVisualHighlight(finalEvent);
      accepted.push(finalEvent);

      // ONLY enqueue CONFIRMED findings for tutor explanation/voice.
      // Provisional or uncertain findings NEVER interrupt recitation or trigger voice.
      if (finalEvent.certainty === 'confirmed') {
        this.enqueueEvent(finalEvent);
      }
    }

    // Emit synchronous snapshot so Mushaf UI updates with zero LLM latency
    this.emitSnapshot();
    void this.maybeDrainQueue();
    return accepted;
  }

  /**
   * Handle an explicit learner question in INTERACTIVE mode.
   * Uses only current confirmed assessment events as grounding context.
   */
  public async askLearnerQuestion(question: string): Promise<TutorFeedbackPayload | null> {
    if (this.destroyed || this.status === 'cancelled') return null;
    const trimmed = question.trim().slice(0, 400);
    if (!trimmed) return null;
    if (this.mode !== 'interactive') {
      return null;
    }
    if (this.tutorInFlight) {
      this.abortActiveTutor();
    }

    const confirmedEvents = this.events.filter(
      (e) => e.certainty === 'confirmed' && e.surahNumber === this.surahNumber && e.ayahNumber === this.ayahNumber
    );
    const topEvent = confirmedEvents.slice().sort((a, b) => a.priority - b.priority)[0];
    return this.dispatchTutorRequest(
      topEvent ? [topEvent] : [],
      trimmed,
      !this.isReciting && this.voiceEnabled
    );
  }

  public cancel(): void {
    if (this.destroyed) return;
    this.abortActiveTutor();
    this.status = 'cancelled';
    this.isReciting = false;
    this.inNaturalPause = false;
    this.queue = [];
    this.awaitingRepeatForKey = null;
    this.emitSnapshot();
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.cancel();
    this.destroyed = true;
  }

  public getSnapshot(): OrchestratorSnapshot {
    return {
      sessionId: this.sessionId,
      status: this.status,
      mode: this.mode,
      language: this.language,
      surahNumber: this.surahNumber,
      surahName: this.surahName,
      ayahNumber: this.ayahNumber,
      isReciting: this.isReciting,
      inNaturalPause: this.inNaturalPause,
      events: this.events.map((e) => ({ ...e })),
      visualHighlights: { ...this.visualHighlights },
      queueSize: this.queue.length,
      tutorInFlight: this.tutorInFlight,
      activeTutorResponse: this.activeTutorResponse ? { ...this.activeTutorResponse } : null,
      awaitingRepeatForKey: this.awaitingRepeatForKey,
      fallbackUsed: this.fallbackUsed,
      lastError: this.lastError,
    };
  }

  private validateAndNormalize(
    ev: NormalizedAssessmentEvent,
    nowMs: number
  ): NormalizedAssessmentEvent | null {
    if (!ev || (ev.source !== 'tajweedformer' && ev.source !== 'nabr' && ev.source !== 'tilawa')) return null;
    if (!isValidLocation(ev.surahNumber, ev.ayahNumber)) return null;
    if (!['site', 'madd', 'qalqalah', 'gemination', 'word', 'clean'].includes(ev.rule)) return null;
    if (!['provisional', 'uncertain', 'confirmed'].includes(ev.certainty)) return null;

    // Never allow unvalidated flags to be elevated into confirmed findings
    const safeCertainty: AssessmentCertainty =
      ev.rule !== 'clean' && !ev.isValidated && ev.certainty === 'confirmed'
        ? 'uncertain'
        : ev.certainty;

    const wordIndex =
      typeof ev.wordIndex === 'number' && Number.isInteger(ev.wordIndex) && ev.wordIndex >= 0
        ? ev.wordIndex
        : null;
    const detailLabel = (ev.detailLabel || ev.rule).trim().slice(0, 140);
    const dedupeKey =
      ev.dedupeKey || makeDedupeKey(ev.surahNumber, ev.ayahNumber, wordIndex, ev.rule, detailLabel);

    return {
      ...ev,
      sessionId: this.sessionId,
      timestampMs: nowMs,
      wordIndex,
      detailLabel,
      dedupeKey,
      certainty: safeCertainty,
      priority: RULE_PRIORITY[ev.rule] ?? 4,
      repeatCount: Math.max(1, Math.round(ev.repeatCount || 1)),
      exampleAudioUrls:
        Array.isArray(ev.exampleAudioUrls) && ev.exampleAudioUrls.length > 0
          ? ev.exampleAudioUrls
          : this.getExampleAudioUrls(ev.surahNumber, ev.ayahNumber),
    };
  }

  private updateVisualHighlight(ev: NormalizedAssessmentEvent): void {
    if (ev.wordIndex === null || ev.rule === 'clean') return;
    const key = `${ev.surahNumber}:${ev.ayahNumber}:${ev.wordIndex}`;
    const existing = this.visualHighlights[key];
    // Never downgrade a confirmed review highlight to uncertain
    if (existing && existing.status === 'review' && ev.certainty !== 'confirmed') return;
    this.visualHighlights[key] = {
      surahNumber: ev.surahNumber,
      ayahNumber: ev.ayahNumber,
      wordIndex: ev.wordIndex,
      status: ev.certainty === 'confirmed' ? 'review' : 'uncertain',
      rule: ev.rule,
      label: ev.detailLabel,
      repeatCount: ev.repeatCount,
      eventId: ev.id,
    };
  }

  private enqueueEvent(ev: NormalizedAssessmentEvent): void {
    // Avoid duplicating an identical key already waiting in queue
    const existingIdx = this.queue.findIndex((q) => q.dedupeKey === ev.dedupeKey);
    if (existingIdx >= 0) {
      this.queue[existingIdx] = ev;
      return;
    }
    this.queue.push(ev);
    // Keep highest priority first (lowest number), then oldest timestamp first
    this.queue.sort((a, b) => a.priority - b.priority || a.timestampMs - b.timestampMs);
    if (this.queue.length > this.maxQueueSize) {
      this.queue.length = this.maxQueueSize;
    }
  }

  private canTriggerTutorNow(): boolean {
    if (this.destroyed || this.status === 'cancelled') return false;
    if (this.mode === 'silent') return false;
    if (this.tutorInFlight) return false;
    if (this.queue.length === 0) return false;
    // Never interrupt active recitation!
    if (this.isReciting || !this.inNaturalPause) return false;
    return true;
  }

  private async maybeDrainQueue(): Promise<void> {
    if (!this.canTriggerTutorNow()) return;
    const nextBatch = this.queue.splice(0, 3).filter((e) => e.certainty === 'confirmed');
    if (nextBatch.length === 0) return;

    // Never speak during active recitation; voice allowed only in guided/interactive pauses
    const spokenAllowed = this.voiceEnabled && !this.isReciting && this.inNaturalPause;
    await this.dispatchTutorRequest(nextBatch, undefined, spokenAllowed);
  }

  private abortActiveTutor(): void {
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    this.tutorInFlight = false;
    this.audioPlayer.stop();
  }

  private async dispatchTutorRequest(
    events: NormalizedAssessmentEvent[],
    learnerQuestion: string | undefined,
    wantAudio: boolean
  ): Promise<TutorFeedbackPayload | null> {
    if (this.destroyed || this.status === 'cancelled' || this.mode === 'silent') return null;
    const controller = new AbortController();
    this.activeAbort = controller;
    this.tutorInFlight = true;
    this.lastError = null;
    this.emitSnapshot();

    const anchor = events[0];
    const exampleAudioUrls = anchor
      ? anchor.exampleAudioUrls
      : this.getExampleAudioUrls(this.surahNumber, this.ayahNumber);

    try {
      // Primary: Gemini structured-event tutor (never raw model output, never audio grading)
      const res = await this.fetchImpl(this.tutorVoiceEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          surahName: this.surahName,
          language: this.language,
          mode: this.mode,
          wantAudio,
          source: anchor?.source ?? 'tajweedformer',
          learnerQuestion,
          events: events.map((ev) => ({
            surahNumber: ev.surahNumber,
            ayahNumber: ev.ayahNumber,
            wordIndex: ev.wordIndex,
            wordLabel: ev.wordLabel,
            rule: ev.rule,
            detailLabel: ev.detailLabel,
            certainty: 'confirmed' as const,
            expectedCounts: ev.expectedCounts,
            heardCount: ev.heardCount,
            repeatCount: ev.repeatCount,
          })),
        }),
      });

      if (controller.signal.aborted || this.isInactive()) return null;

      if (!res.ok) {
        throw new Error(`Gemini tutor HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        displayText?: string;
        spokenScript?: string;
        repeatPrompt?: string;
        audioBase64?: string;
        audioMimeType?: string;
        provider?: 'gemini-helium' | 'gemini-voice';
      };

      const text = typeof data.displayText === 'string' ? data.displayText.trim() : '';
      if (!text) {
        throw new Error('Gemini tutor returned empty displayText.');
      }

      const hasRealAudio = Boolean(wantAudio && data.audioBase64 && data.audioMimeType);
      const payload: TutorFeedbackPayload = {
        eventId: anchor?.id ?? `q_${this.now()}`,
        dedupeKey: anchor?.dedupeKey ?? 'question',
        text,
        repeatPrompt: typeof data.repeatPrompt === 'string' ? data.repeatPrompt.trim() : '',
        audioBase64: hasRealAudio ? data.audioBase64 : undefined,
        audioMimeType: hasRealAudio ? data.audioMimeType : undefined,
        exampleAudioUrls,
        provider: hasRealAudio ? 'gemini-voice' : 'gemini-helium',
        spokenAllowed: hasRealAudio,
        isFallback: false,
        mode: this.mode,
        createdAtMs: this.now(),
      };

      this.activeTutorResponse = payload;
      this.fallbackUsed = false;
      if (anchor && anchor.rule !== 'clean') {
        this.awaitingRepeatForKey = anchor.dedupeKey;
      }
      this.tutorInFlight = false;
      if (this.activeAbort === controller) this.activeAbort = null;
      this.emitSnapshot();
      this.onTutorResponse?.(payload);

      if (hasRealAudio && payload.audioBase64 && payload.audioMimeType && !this.isReciting) {
        void this.audioPlayer.play(payload.audioBase64, payload.audioMimeType);
      }
      return payload;
    } catch (err) {
      if (controller.signal.aborted || this.isInactive()) {
        return null;
      }
      // Fallback: keep Mushaf highlights intact, call existing OpenRouter text-only /api/ai/tutor.
      // NEVER fabricate a voice correction!
      this.fallbackUsed = true;
      this.lastError = err instanceof Error ? err.message : 'Gemini tutor unavailable.';
      return this.runOpenRouterFallback(events, exampleAudioUrls, controller);
    }
  }

  private async runOpenRouterFallback(
    events: NormalizedAssessmentEvent[],
    exampleAudioUrls: string[],
    controller: AbortController
  ): Promise<TutorFeedbackPayload | null> {
    const anchor = events[0];
    try {
      const res = await this.fetchImpl(this.tutorFallbackEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          surahName: this.surahName,
          surahNumber: anchor?.surahNumber ?? this.surahNumber,
          ayahNumber: anchor?.ayahNumber ?? this.ayahNumber,
          language: this.language,
          flagsSummary: formatFallbackFlagsSummary(events),
        }),
      });

      if (controller.signal.aborted || this.isInactive()) return null;
      if (!res.ok) {
        throw new Error(`Fallback tutor HTTP ${res.status}`);
      }

      const data = (await res.json()) as { explanation?: string };
      const text = typeof data.explanation === 'string' ? data.explanation.trim() : '';
      if (!text) {
        throw new Error('Fallback tutor returned empty text.');
      }

      const payload: TutorFeedbackPayload = {
        eventId: anchor?.id ?? `fb_${this.now()}`,
        dedupeKey: anchor?.dedupeKey ?? 'fallback',
        text,
        repeatPrompt: '',
        exampleAudioUrls,
        provider: 'openrouter-fallback',
        spokenAllowed: false,
        isFallback: true,
        mode: this.mode,
        createdAtMs: this.now(),
      };

      this.activeTutorResponse = payload;
      if (anchor && anchor.rule !== 'clean') {
        this.awaitingRepeatForKey = anchor.dedupeKey;
      }
      this.tutorInFlight = false;
      if (this.activeAbort === controller) this.activeAbort = null;
      this.emitSnapshot();
      this.onTutorResponse?.(payload);
      return payload;
    } catch {
      if (controller.signal.aborted || this.isInactive()) return null;
      // Both Gemini and OpenRouter unavailable — keep visual Mushaf highlights functional
      // and never fabricate a correction.
      this.tutorInFlight = false;
      if (this.activeAbort === controller) this.activeAbort = null;
      this.emitSnapshot();
      return null;
    }
  }

  private isInactive(): boolean {
    return this.destroyed || this.status === 'cancelled';
  }

  private emitSnapshot(): void {
    this.onStateChange?.(this.getSnapshot());
  }
}
