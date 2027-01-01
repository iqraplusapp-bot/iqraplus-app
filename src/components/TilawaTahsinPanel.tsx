import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mic, Send, Square, WifiOff } from 'lucide-react';
import type { TilawaSession } from '@tilawa/core';
import type { Microphone } from '@tilawa/core/web';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import type { PreparedMicrophone } from '@tilawa/core/web';
import {
  applyTilawaEvent,
  createInitialTilawaState,
  formatTilawaErrorMessage,
  isTilawaModelCached,
  loadTilawaEngine,
  prepareTilawaMicSync,
  type TilawaSessionMode,
  type TilawaWordHighlightState,
} from '../lib/tilawaClient';
import {
  TahsinFeedbackOrchestrator,
  type OrchestratorSnapshot,
} from '../lib/tahsinFeedbackOrchestrator';

export type { TilawaWordHighlightState } from '../lib/tilawaClient';

export interface TilawaTahsinPanelHandle {
  start: () => void;
  stop: () => void;
  toggle: () => void;
  setVoiceEnabled: (enabled: boolean) => void;
}

interface TilawaTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  /** Optional ending ayah for declared memorization passage mode (defaults to surah end when omitted). */
  toAyahNumber?: number;
  /** When true (Mushaf 30-juz mode), allow continuous cross-surah tracking up to 114:6. */
  continuousMushaf?: boolean;
  contextLabel?: string;
  onWordStatuses?: (state: TilawaWordHighlightState | null) => void;
  onStatusChange?: (status: 'idle' | 'loading' | 'listening' | 'finishing', error?: string | null) => void;
  onOrchestratorSnapshot?: (snap: OrchestratorSnapshot) => void;
  resolveWordLabel?: (surahNumber: number, ayahNumber: number, zeroBasedWordIndex: number) => string | null;
}

const COPY = {
  id: {
    title: 'Tilawa Offline (On-Device)',
    subtitle: 'Pelacakan kata, hafalan, & tajwid langsung di perangkat tanpa server (WASM 1-thread).',
    start: 'Mulai Tilawa Offline',
    stop: 'Selesai',
    loading: 'Menyiapkan model Tilawa…',
    listening: 'Mendengarkan (offline)…',
    finishing: 'Menyelesaikan evaluasi…',
    offlineReady: 'Offline siap (tersimpan di perangkat)',
    downloadHint: 'Unduhan pertama ±42 MB (disimpan otomatis di Cache API browser).',
    confirmed: 'Benar',
    mistakes: 'Catatan',
    skipped: 'Terlewat',
    noMistakeYet: 'Belum ada catatan kesalahan dari Tilawa.',
    askPlaceholder: 'Tanya Ustadz AI · Gemini tentang catatan Tilawa…',
    askSend: 'Tanya',
    disclaimer: 'Umpan balik otomatis membantu latihan mandiri dan tidak menggantikan guru yang berkompeten.',
    stageModel: 'Mengunduh model suara',
    stageReference: 'Memuat referensi Hafs',
    stageWarmup: 'Menyiapkan mesin WASM',
    modeMemorization: 'Hafalan',
    modeFree: 'Tilawah Bebas',
    modeHintFree: 'Baca dari surat mana saja di 30 juz — Tilawa akan menemukan ayatnya otomatis.',
    pronunciationLabel: 'Tajwid & Pelafalan',
    ayahsCount: 'Ayat',
    stateAcquiring: 'Mencari ayat…',
    stateLocked: 'Terkunci',
    stateAmbiguous: 'Memastikan posisi…',
    stateLost: 'Menunggu suara…',
    awayPrefix: 'Terdeteksi di',
    awaySuffix: '— kembali ke bacaan yang dituju.',
  },
  en: {
    title: 'Tilawa Offline (On-Device)',
    subtitle: 'On-device word tracking, memorization & tajweed with no server (single-thread WASM).',
    start: 'Start Tilawa Offline',
    stop: 'Stop',
    loading: 'Preparing Tilawa model…',
    listening: 'Listening (offline)…',
    finishing: 'Finalizing check…',
    offlineReady: 'Offline ready (cached on device)',
    downloadHint: 'First download ~42 MB (cached automatically in browser Cache API).',
    confirmed: 'Correct',
    mistakes: 'Notes',
    skipped: 'Skipped',
    noMistakeYet: 'No mistakes flagged by Tilawa yet.',
    askPlaceholder: 'Ask AI Tutor · Gemini about Tilawa feedback…',
    askSend: 'Ask',
    disclaimer: 'Automated feedback supports self-practice and does not replace a qualified teacher.',
    stageModel: 'Downloading acoustic model',
    stageReference: 'Loading Hafs reference',
    stageWarmup: 'Warming up WASM engine',
    modeMemorization: 'Memorization',
    modeFree: 'Find by Reciting',
    modeHintFree: 'Recite from anywhere across all 30 juz — Tilawa locks onto the ayah automatically.',
    pronunciationLabel: 'Pronunciation & Tajweed',
    ayahsCount: 'Ayahs',
    stateAcquiring: 'Finding ayah…',
    stateLocked: 'Locked',
    stateAmbiguous: 'Confirming position…',
    stateLost: 'Waiting for audio…',
    awayPrefix: 'Heard at',
    awaySuffix: '— return to your declared passage.',
  },
  ar: {
    title: 'Tilawa بدون إنترنت (على الجهاز)',
    subtitle: 'تتبّع الكلمات والحفظ والتجويد مباشرة على الجهاز دون خادم (WASM).',
    start: 'ابدأ Tilawa',
    stop: 'إيقاف',
    loading: 'جارٍ تجهيز نموذج Tilawa…',
    listening: 'يستمع الآن (محلياً)…',
    finishing: 'جارٍ إنهاء التقييم…',
    offlineReady: 'جاهز دون إنترنت (محفوظ محلياً)',
    downloadHint: 'التحميل الأول نحو 42 ميجابايت (يُحفظ تلقائياً في ذاكرة المتصفح).',
    confirmed: 'صحيح',
    mistakes: 'ملاحظات',
    skipped: 'متروك',
    noMistakeYet: 'لم تسجل Tilawa أي خطأ بعد.',
    askPlaceholder: 'اسأل المعلّم الذكي عن ملاحظة Tilawa…',
    askSend: 'إرسال',
    disclaimer: 'التقييم الآلي مساعد للتدريب ولا يُغني عن معلّم متقن.',
    stageModel: 'تحميل النموذج الصوتي',
    stageReference: 'تحميل مرجع حفص',
    stageWarmup: 'تهيئة محرك WASM',
    modeMemorization: 'حفظ',
    modeFree: 'تلاوة حرة',
    modeHintFree: 'اقرأ من أي موضع في المصحف وسيتم تحديد السورة والآية تلقائياً.',
    pronunciationLabel: 'النطق والتجويد',
    ayahsCount: 'الآيات',
    stateAcquiring: 'جارٍ تحديد الآية…',
    stateLocked: 'متتبّع',
    stateAmbiguous: 'تأكيد الموضع…',
    stateLost: 'بانتظار الصوت…',
    awayPrefix: 'سُمع في',
    awaySuffix: '— عُد إلى المقطع المحدد.',
  },
} as const;

export const TilawaTahsinPanel = forwardRef<TilawaTahsinPanelHandle, TilawaTahsinPanelProps>(({
  surahNumber,
  ayahNumber,
  toAyahNumber,
  continuousMushaf = false,
  onWordStatuses,
  onStatusChange,
  onOrchestratorSnapshot,
  resolveWordLabel,
}, ref) => {
  const { language } = useApp();
  const c = COPY[language] ?? COPY.id;

  const [status, setStatus] = useState<'idle' | 'loading' | 'listening' | 'finishing'>('idle');
  const [cached, setCached] = useState(false);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<TilawaWordHighlightState | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [recitationMode, setRecitationMode] = useState<TilawaSessionMode>('memorization');
  const [pronunciationEnabled, setPronunciationEnabled] = useState(true);
  const [micLevelPct, setMicLevelPct] = useState(0);
  const [questionDraft, setQuestionDraft] = useState('');
  const [orchSnap, setOrchSnap] = useState<OrchestratorSnapshot | null>(null);

  const micRef = useRef<Microphone | null>(null);
  const preparedMicRef = useRef<PreparedMicrophone | null>(null);
  const sessionRef = useRef<TilawaSession | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const onEndedUnsubRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const lastLevelTsRef = useRef(0);
  const runIdRef = useRef(0);
  const startingRef = useRef(false);
  const activePassageRef = useRef<{
    mode: TilawaSessionMode;
    surahNumber: number;
    ayahNumber: number;
    toAyahNumber?: number;
    continuousMushaf: boolean;
  } | null>(null);
  const sessionCounterRef = useRef(0);
  const stateRef = useRef<TilawaWordHighlightState | null>(null);
  const orchestratorRef = useRef<TahsinFeedbackOrchestrator | null>(null);
  const surahNumberRef = useRef(surahNumber);
  surahNumberRef.current = surahNumber;
  const onWordStatusesRef = useRef(onWordStatuses);
  onWordStatusesRef.current = onWordStatuses;
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  const onOrchestratorSnapshotRef = useRef(onOrchestratorSnapshot);
  onOrchestratorSnapshotRef.current = onOrchestratorSnapshot;
  const resolveWordLabelRef = useRef(resolveWordLabel);
  resolveWordLabelRef.current = resolveWordLabel;
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    isTilawaModelCached().then(setCached).catch(() => {});
  }, []);

  useEffect(() => {
    onStatusChangeRef.current?.(status, errorMsg);
  }, [status, errorMsg]);

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'interactive',
      language,
      surahNumber,
      surahName,
      ayahNumber,
      voiceEnabled,
      dedupeCooldownMs: 12000,
      onStateChange: (snap) => {
        setOrchSnap(snap);
        onOrchestratorSnapshotRef.current?.(snap);
      },
    });
    orchestratorRef.current = orch;
    const init = orch.getSnapshot();
    setOrchSnap(init);
    onOrchestratorSnapshotRef.current?.(init);
    return () => {
      orch.destroy();
      orchestratorRef.current = null;
    };
    // Initialize once on mount; sync language/voice/context below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    orchestratorRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    orchestratorRef.current?.setVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

  const stopSession = useCallback(async (opts?: { discardState?: boolean }) => {
    const stopRunId = ++runIdRef.current;
    startingRef.current = false;
    activePassageRef.current = null;

    abortRef.current?.abort();
    abortRef.current = null;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }

    const mic = micRef.current;
    const prepared = preparedMicRef.current;
    const sess = sessionRef.current;
    const unsub = unsubRef.current;
    const onEndedUnsub = onEndedUnsubRef.current;
    micRef.current = null;
    preparedMicRef.current = null;
    sessionRef.current = null;
    unsubRef.current = null;
    onEndedUnsubRef.current = null;
    setMicLevelPct(0);

    const prevState = stateRef.current;
    const activeSurah = prevState?.position?.surah ?? prevState?.surahNumber;
    const shouldDiscard = Boolean(
      opts?.discardState || (prevState && activeSurah !== surahNumberRef.current)
    );

    if (shouldDiscard) {
      unsub?.();
      onEndedUnsub?.();
      stateRef.current = null;
      setSnapshot(null);
      onWordStatusesRef.current?.(null);
    }

    if (!mic && !sess) {
      prepared?.release();
      orchestratorRef.current?.setReciting(false);
      if (stopRunId === runIdRef.current) {
        setStatus('idle');
        setProgress(null);
      }
      return;
    }

    if (stopRunId === runIdRef.current) {
      setStatus('finishing');
    }
    try {
      if (mic) {
        const finalEvents = await mic.stop();
        if (
          !shouldDiscard &&
          stopRunId === runIdRef.current &&
          stateRef.current &&
          Array.isArray(finalEvents)
        ) {
          let next = stateRef.current;
          for (const ev of finalEvents) {
            next = applyTilawaEvent(next, ev, languageRef.current);
          }
          stateRef.current = next;
          setSnapshot(next);
          onWordStatusesRef.current?.(next);
        }
      } else if (sess) {
        await sess.end();
      }
    } catch {
      // ignore stop errors
    } finally {
      unsub?.();
      onEndedUnsub?.();
      prepared?.release();

      const orch = orchestratorRef.current;
      if (orch) {
        orch.setReciting(false);
        const finalState = shouldDiscard ? null : stateRef.current;
        if (
          finalState &&
          (finalState.position?.surah ?? finalState.surahNumber) === surahNumberRef.current &&
          (finalState.confirmedKeys.size > 0 || finalState.mistakes.length > 0)
        ) {
          const anchorSurah = finalState.position?.surah ?? finalState.surahNumber;
          const anchorAyah = finalState.position?.ayah ?? finalState.startAyah;
          const surahName = SURAHS.find((s) => s.number === anchorSurah)?.name ?? `Surah ${anchorSurah}`;
          const curSnap = orch.getSnapshot();
          if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
            orch.startSession(anchorSurah, anchorAyah, surahName);
          }
          orch.ingestTilawaState({
            state: finalState,
            surahName,
            resolveWordLabel: resolveWordLabelRef.current,
            sessionEnded: true,
          });
          orch.setNaturalPause(true);
        }
      }
      if (stopRunId === runIdRef.current) {
        setStatus('idle');
        setProgress(null);
      }
    }
  }, []);

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    orchestratorRef.current?.setContext(surahNumber, ayahNumber, surahName);

    const hasActiveOrLoading = Boolean(
      activePassageRef.current ||
        startingRef.current ||
        abortRef.current ||
        micRef.current ||
        sessionRef.current
    );
    if (!hasActiveOrLoading) return;

    const ap = activePassageRef.current;
    // Free Recitation ("Find by Reciting") intentionally follows any surah/ayah the user recites.
    if (ap?.mode === 'free') return;

    const sameSurah = Boolean(ap && ap.surahNumber === surahNumber);
    const sameToAyah = Boolean(ap && ap.toAyahNumber === toAyahNumber);
    const sameMode = Boolean(ap && ap.continuousMushaf === continuousMushaf);
    const pos = stateRef.current?.position;
    const isNaturalAdvance = Boolean(
      sameMode &&
        sameToAyah &&
        pos &&
        (ap?.continuousMushaf
          ? (pos.surah === surahNumber && pos.ayah >= ayahNumber) ||
            pos.surah === surahNumber + 1
          : sameSurah &&
            pos.surah === surahNumber &&
            pos.ayah === ayahNumber &&
            (!ap?.toAyahNumber || ayahNumber <= ap.toAyahNumber))
    );
    if (!isNaturalAdvance) {
      void stopSession({ discardState: true });
    }
  }, [surahNumber, ayahNumber, toAyahNumber, continuousMushaf, stopSession]);

  const startSession = useCallback(async () => {
    if (startingRef.current || micRef.current || sessionRef.current || abortRef.current) {
      return;
    }

    const runId = ++runIdRef.current;
    startingRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    const targetSurah = surahNumber;
    const targetStartAyah = ayahNumber;
    const targetToAyah = toAyahNumber;
    const targetMode: TilawaSessionMode = recitationMode;
    const targetPronunciation = pronunciationEnabled;
    const isContinuousMushaf = Boolean(
      targetMode === 'memorization' && continuousMushaf && !targetToAyah
    );
    activePassageRef.current = {
      mode: targetMode,
      surahNumber: targetSurah,
      ayahNumber: targetStartAyah,
      toAyahNumber: targetToAyah,
      continuousMushaf: isContinuousMushaf,
    };

    setErrorMsg(null);
    setProgress(null);
    setMicLevelPct(0);
    setStatus('loading');

    // Acquire microphone inside the user tap gesture before awaiting model download (iOS Safari fix).
    let preparedMic: PreparedMicrophone | null = null;
    try {
      preparedMic = prepareTilawaMicSync();
      preparedMicRef.current = preparedMic;
    } catch (micErr) {
      abortRef.current = null;
      startingRef.current = false;
      activePassageRef.current = null;
      const msg = formatTilawaErrorMessage(micErr, languageRef.current);
      setErrorMsg(msg);
      setStatus('idle');
      orchestratorRef.current?.handleMicInterruption(msg);
      return;
    }

    const surahMeta = SURAHS.find((s) => s.number === targetSurah);
    const endAyah = targetToAyah
      ? Math.max(targetStartAyah, targetToAyah)
      : Math.max(targetStartAyah, surahMeta?.ayahCount ?? targetStartAyah);

    let localSession: TilawaSession | null = null;
    let localUnsub: (() => void) | null = null;
    let localEndedUnsub: (() => void) | null = null;

    try {
      const tilawa = await loadTilawaEngine({
        signal: controller.signal,
        onProgress: (p) => {
          if (controller.signal.aborted || runId !== runIdRef.current) return;
          const label =
            p.stage === 'model'
              ? c.stageModel
              : p.stage === 'reference'
                ? c.stageReference
                : c.stageWarmup;
          setProgress({ label, pct: Math.max(0, Math.min(100, Math.round(p.fraction * 100))) });
        },
      });
      if (controller.signal.aborted || runId !== runIdRef.current) {
        preparedMic.release();
        if (preparedMicRef.current === preparedMic) preparedMicRef.current = null;
        return;
      }

      setCached(true);
      setProgress(null);

      const policy = {
        pronunciation: targetPronunciation,
        confirm: { after: 'next-word' as const },
      };
      const session =
        targetMode === 'free'
          ? tilawa.startFreeRecitation(policy)
          : isContinuousMushaf
            ? tilawa.startMemorization(
                {
                  from: { surah: targetSurah, ayah: targetStartAyah },
                  to: { surah: 114, ayah: 6 },
                },
                policy
              )
            : tilawa.startMemorization(
                { surah: targetSurah, fromAyah: targetStartAyah, toAyah: endAyah },
                policy
              );
      localSession = session;
      sessionRef.current = session;

      const initial = createInitialTilawaState(
        ++sessionCounterRef.current,
        targetSurah,
        targetStartAyah,
        targetMode
      );
      stateRef.current = initial;
      setSnapshot(initial);
      onWordStatusesRef.current?.(initial);

      const surahName = surahMeta?.name ?? `Surah ${targetSurah}`;
      orchestratorRef.current?.startSession(targetSurah, targetStartAyah, surahName);
      orchestratorRef.current?.setReciting(true);

      localUnsub = session.subscribe((ev) => {
        if (runId !== runIdRef.current || sessionRef.current !== session) return;
        const cur = stateRef.current;
        if (!cur) return;
        const next = applyTilawaEvent(cur, ev, languageRef.current);
        if (next !== cur) {
          stateRef.current = next;
          setSnapshot(next);
          onWordStatusesRef.current?.(next);

          // Real-time feedback: feed confirmed Tilawa mistakes to AI Coach · Gemini
          // with a gentle pause debounce (matching Nabr Pro behavior).
          const orch = orchestratorRef.current;
          if (orch && next.mistakes.some((m) => !m.provisionalDue)) {
            const anchorSurah = next.position?.surah ?? next.surahNumber;
            const anchorName =
              SURAHS.find((s) => s.number === anchorSurah)?.name ?? `Surah ${anchorSurah}`;
            const curSnap = orch.getSnapshot();
            if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
              orch.startSession(anchorSurah, next.position?.ayah ?? next.startAyah, anchorName);
              orch.setReciting(true);
            }
            const ingested = orch.ingestTilawaState({
              state: next,
              surahName: anchorName,
              resolveWordLabel: resolveWordLabelRef.current,
              sessionEnded: false,
            });
            if (ingested.length > 0) {
              if (pauseTimerRef.current !== null) {
                window.clearTimeout(pauseTimerRef.current);
              }
              pauseTimerRef.current = window.setTimeout(() => {
                pauseTimerRef.current = null;
                orchestratorRef.current?.setNaturalPause(true);
              }, 1800);
            }
          }
        }
      });
      unsubRef.current = localUnsub;

      localEndedUnsub = session.onEnded(() => {
        if (runId !== runIdRef.current || sessionRef.current !== session) return;
        micRef.current = null;
        sessionRef.current = null;
        unsubRef.current?.();
        unsubRef.current = null;
        onEndedUnsubRef.current = null;
        startingRef.current = false;
        activePassageRef.current = null;
        preparedMicRef.current = null;
        setMicLevelPct(0);
        setStatus('idle');
        setProgress(null);
        orchestratorRef.current?.setReciting(false);
      });
      onEndedUnsubRef.current = localEndedUnsub;

      const mic = await tilawa.listen(session, {
        prepared: preparedMic,
        onLevel: (db) => {
          if (runId !== runIdRef.current) return;
          const now = Date.now();
          if (now - lastLevelTsRef.current < 80) return;
          lastLevelTsRef.current = now;
          const pct = Math.max(0, Math.min(100, Math.round(((db + 55) / 50) * 100)));
          setMicLevelPct(pct);
        },
        onError: (err) => {
          if (runId !== runIdRef.current) return;
          setErrorMsg(formatTilawaErrorMessage(err, languageRef.current));
        },
      });
      preparedMicRef.current = null;
      if (controller.signal.aborted || runId !== runIdRef.current) {
        localUnsub();
        localEndedUnsub();
        if (unsubRef.current === localUnsub) unsubRef.current = null;
        if (onEndedUnsubRef.current === localEndedUnsub) onEndedUnsubRef.current = null;
        if (sessionRef.current === session) sessionRef.current = null;
        await mic.stop().catch(() => {});
        return;
      }
      if (abortRef.current === controller) abortRef.current = null;
      startingRef.current = false;
      micRef.current = mic;
      setStatus('listening');
    } catch (err) {
      preparedMic.release();
      if (preparedMicRef.current === preparedMic) preparedMicRef.current = null;
      localUnsub?.();
      localEndedUnsub?.();
      if (unsubRef.current === localUnsub) unsubRef.current = null;
      if (onEndedUnsubRef.current === localEndedUnsub) onEndedUnsubRef.current = null;
      if (localSession) {
        if (sessionRef.current === localSession) sessionRef.current = null;
        await localSession.end().catch(() => {});
      }
      if (abortRef.current === controller) abortRef.current = null;
      if (runId === runIdRef.current) {
        startingRef.current = false;
        activePassageRef.current = null;
        setMicLevelPct(0);
        if (!controller.signal.aborted) {
          const msg = formatTilawaErrorMessage(err, languageRef.current);
          setErrorMsg(msg);
          setProgress(null);
          setStatus('idle');
          orchestratorRef.current?.handleMicInterruption(msg);
        }
      }
    }
  }, [ayahNumber, c.stageModel, c.stageReference, c.stageWarmup, continuousMushaf, pronunciationEnabled, recitationMode, surahNumber, toAyahNumber]);

  const toggle = useCallback(() => {
    if (startingRef.current || abortRef.current || micRef.current || sessionRef.current) {
      void stopSession();
    } else if (status === 'idle') {
      void startSession();
    }
  }, [startSession, status, stopSession]);

  useImperativeHandle(
    ref,
    () => ({
      start: () => {
        if (!startingRef.current && !abortRef.current && !micRef.current && !sessionRef.current) {
          void startSession();
        }
      },
      stop: () => {
        if (startingRef.current || abortRef.current || micRef.current || sessionRef.current) {
          void stopSession();
        }
      },
      toggle,
      setVoiceEnabled,
    }),
    [startSession, stopSession, toggle]
  );

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      startingRef.current = false;
      activePassageRef.current = null;
      abortRef.current?.abort();
      abortRef.current = null;
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      unsubRef.current?.();
      unsubRef.current = null;
      onEndedUnsubRef.current?.();
      onEndedUnsubRef.current = null;
      const mic = micRef.current;
      const prepared = preparedMicRef.current;
      const sess = sessionRef.current;
      micRef.current = null;
      preparedMicRef.current = null;
      sessionRef.current = null;
      if (mic) {
        void mic.stop().catch(() => {});
      } else {
        prepared?.release();
        if (sess) void sess.end().catch(() => {});
      }
    };
  }, []);

  const visibleMistakes = snapshot?.mistakes.filter((m) => !m.provisionalDue) ?? [];
  const skippedCount = snapshot?.skippedKeys.size ?? 0;

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE] flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
            <span>{c.title}</span>
          </p>
          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.subtitle}</p>
        </div>
        {cached ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
            <CheckCircle2 className="w-3 h-3" />
            <span>{c.offlineReady}</span>
          </span>
        ) : (
          <span className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] shrink-0 text-end max-w-[14rem]">
            {c.downloadHint}
          </span>
        )}
      </div>

      {/* Mode & Pronunciation toggles matching yazinsai/tilawa */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[#EEF2EF] dark:bg-[#19221E] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            disabled={status !== 'idle'}
            onClick={() => setRecitationMode('memorization')}
            className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-60 ${
              recitationMode === 'memorization'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            {c.modeMemorization}
          </button>
          <button
            type="button"
            disabled={status !== 'idle'}
            onClick={() => setRecitationMode('free')}
            className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-60 ${
              recitationMode === 'free'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            {c.modeFree}
          </button>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={pronunciationEnabled}
            disabled={status !== 'idle'}
            onChange={(e) => setPronunciationEnabled(e.target.checked)}
            className="rounded border-[#DCE3DD] text-[#0F5132] focus:ring-[#0F5132]/30"
          />
          <span>{c.pronunciationLabel}</span>
        </label>
      </div>

      {recitationMode === 'free' && status === 'idle' && (
        <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.modeHintFree}</p>
      )}

      {progress && status === 'loading' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4F5E56] dark:text-[#9FB0A7]">
            <span>{progress.label}</span>
            <span className="font-mono tabular-nums">{progress.pct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-[#E6ECE7] dark:bg-[#1E2823] overflow-hidden">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#7BC49A] transition-all duration-150"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
        </div>
      )}

      {status === 'listening' && (
        <div className="flex items-center gap-2.5 text-[11px]">
          <div className="flex-1 h-1.5 rounded-full bg-[#E6ECE7] dark:bg-[#1E2823] overflow-hidden">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#7BC49A] transition-all duration-75"
              style={{ width: `${micLevelPct}%` }}
            />
          </div>
          <span
            className={`font-semibold shrink-0 ${
              snapshot?.trackerState === 'locked'
                ? 'text-emerald-700 dark:text-emerald-300'
                : snapshot?.trackerState === 'ambiguous'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-sky-700 dark:text-sky-300'
            }`}
          >
            {snapshot?.trackerState === 'locked'
              ? c.stateLocked
              : snapshot?.trackerState === 'ambiguous'
                ? c.stateAmbiguous
                : snapshot?.trackerState === 'lost'
                  ? c.stateLost
                  : c.stateAcquiring}
          </span>
        </div>
      )}

      {snapshot?.away && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
          {c.awayPrefix}{' '}
          <strong>
            {SURAHS.find((s) => s.number === snapshot.away!.surah)?.name ?? `QS. ${snapshot.away.surah}`}:
            {snapshot.away.ayah}
          </strong>{' '}
          {c.awaySuffix}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 px-3 py-2 flex items-start gap-2 text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={status === 'finishing'}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold text-white transition-colors disabled:opacity-60 ${
            status === 'listening'
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-[#0F5132] hover:bg-[#0B3E26]'
          }`}
        >
          {status === 'loading' || status === 'finishing' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : status === 'listening' ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
          <span>
            {status === 'loading'
              ? c.loading
              : status === 'listening'
                ? c.stop
                : status === 'finishing'
                  ? c.finishing
                  : c.start}
          </span>
        </button>

        {snapshot && (
          <div className="flex items-center gap-2.5 text-[11px] font-medium">
            <span className="text-emerald-700 dark:text-emerald-300 tabular-nums">
              {c.confirmed}: <strong>{snapshot.confirmedKeys.size}</strong>
            </span>
            <span className="text-rose-700 dark:text-rose-300 tabular-nums">
              {c.mistakes}: <strong>{visibleMistakes.length}</strong>
            </span>
            {skippedCount > 0 && (
              <span className="text-orange-700 dark:text-orange-300 tabular-nums">
                {c.skipped}: <strong>{skippedCount}</strong>
              </span>
            )}
            {snapshot.ayahsRecited.size > 0 && (
              <span className="text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
                {c.ayahsCount}: <strong>{snapshot.ayahsRecited.size}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {visibleMistakes.length > 0 ? (
        <ul className="space-y-1 max-h-36 overflow-y-auto pr-1">
          {visibleMistakes.map((m) => (
            <li
              key={m.id}
              className="rounded-xl border border-[#E6ECE7] dark:border-[#212C27] bg-[#F8FAF8] dark:bg-[#0D1210] px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">{m.message}</span>
              <span className="text-[10px] font-mono text-[#5E6E66] dark:text-[#8FA097] shrink-0">
                {m.surah}:{m.ayah} #{m.word}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        snapshot &&
        snapshot.confirmedKeys.size > 0 && (
          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.noMistakeYet}</p>
        )
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const q = questionDraft.trim();
          if (!q || !orchestratorRef.current) return;
          setQuestionDraft('');
          void orchestratorRef.current.askLearnerQuestion(q);
        }}
        className="pt-2 border-t border-[#E6ECE7] dark:border-[#212C27] flex items-center gap-2"
      >
        <input
          type="text"
          value={questionDraft}
          onChange={(e) => setQuestionDraft(e.target.value)}
          placeholder={c.askPlaceholder}
          className="flex-1 min-w-0 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F8FAF8] dark:bg-[#0D1210] px-3 py-2 text-xs text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
        />
        <button
          type="submit"
          disabled={!questionDraft.trim() || Boolean(orchSnap?.tutorInFlight)}
          className="inline-flex items-center gap-1 rounded-xl bg-[#0F5132] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{c.askSend}</span>
        </button>
      </form>

      <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">{c.disclaimer}</p>
    </div>
  );
});
TilawaTahsinPanel.displayName = 'TilawaTahsinPanel';
