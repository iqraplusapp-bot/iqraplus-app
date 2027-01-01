import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCheck, Loader2, Mic, Play, Repeat, Send, Sparkles, Square, Stethoscope, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { getVerifiedAyahAudioUrls } from '../lib/qariAudio';
import {
  extractEngineHeads,
  formatTajweedError,
  getQuranLabKeyIssue,
  getTajweedClient,
  getTajweedModel,
  isQuranLabConfigured,
  loadReferenceInput,
  runTajweedDiagnose,
  startTajweedListen,
  type TajweedClip,
  type TajweedDiagnosis,
  type TajweedSession,
} from '../lib/tajweedFormer';
import { runFeedbackEngine, type EngineResult } from '../lib/tajweedEngine';
import { runEngineVectorsLiveCheck, type LiveCheckReport } from '../lib/engineVectorsLiveCheck';
import {
  TahsinFeedbackOrchestrator,
  type FeedbackPolicyMode,
  type OrchestratorSnapshot,
} from '../lib/tahsinFeedbackOrchestrator';

export interface TajweedFormerPanelHandle {
  start: () => void;
  stop: () => void;
  toggle: () => void;
  setVoiceEnabled: (enabled: boolean) => void;
}

interface TajweedFormerPanelProps {
  surahNumber: number;
  ayahNumber: number;
  autoRunSample?: boolean;
  contextLabel?: string;
  onEngineResult?: (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => void;
  /** Soft positional word-follow text while streaming (never used to flag mistakes). */
  onLiveFollow?: (heardText: string) => void;
  /** Non-judging live recognized-text preview while streaming. */
  onLivePreview?: (preview: { settled: string; tentative: string }) => void;
  onListeningChange?: (listening: boolean) => void;
  onStartQariFallback?: (surahNumber: number, ayahNumber: number, loopCount?: number) => void;
  onDrillLogged?: (info: { surahNumber: number; ayahNumber: number; loops: number }) => void;
  onStatusChange?: (status: 'idle' | 'loading' | 'listening' | 'finishing', error?: string | null) => void;
  onOrchestratorSnapshot?: (snap: OrchestratorSnapshot) => void;
}

const COPY = {
  id: {
    title: 'TajweedFormer (On-Device)',
    subtitle: 'Pengenalan bacaan Al-Qur\'an langsung di perangkat (offline setelah unduhan pertama).',
    start: 'Mulai Dengarkan',
    stop: 'Selesai',
    loading: 'Menyiapkan model…',
    listening: 'Mendengarkan…',
    sample: 'Coba Klip Sampel',
    diagnose: 'Diagnosa SDK',
    liveCheck: 'Cek Vektor Engine',
    notConfigured: 'Tambahkan VITE_QURANLAB_KEY (web key qlk_v1_...) di .env.local untuk mengaktifkan TajweedFormer.',
    wrongKeyType: 'VITE_QURANLAB_KEY berisi token setup/asisten, bukan web SDK key (qlk_v1_...). Perbarui VITE_QURANLAB_KEY di Settings > Secrets.',
    settledLabel: 'Terekam',
    reviewHeading: 'Perlu dicek kembali',
    allClear: 'Tidak ada bagian yang ditandai pada bacaan ini (preset strict).',
    disclaimer: 'Umpan balik tajwid otomatis bisa keliru dan tidak menggantikan guru yang berkompeten.',
    sampleRunning: 'Memutar klip sampel…',
    wordPrefix: 'Kata',
    expected: 'Rujukan',
    heard: 'Terdengar',
    unvalidated: 'belum tervalidasi',
    tutorHeading: 'Tutor AI',
    tutorNote: 'Menjelaskan temuan terkonfirmasi TajweedFormer — bukan penilaian ulang atau fatwa.',
    tutorLoading: 'Menyiapkan penjelasan latihan…',
    tutorUnavailable: 'Tutor AI belum tersedia. Hasil mesin TajweedFormer & penanda mushaf tetap aktif.',
    modeSilent: 'Senyap',
    modeGuided: 'Terpandu',
    modeInteractive: 'Interaktif',
    playQari: 'Contoh Qari',
    fallbackBadge: 'Teks (OpenRouter)',
    awaitingRepeat: 'Ulangi bagian ini lalu tunggu pemeriksaan berikutnya.',
    askPlaceholder: 'Tanya seputar catatan bacaan ini…',
    askSend: 'Tanya',
    qariFallbackBtn: 'Lanjut Ikuti Qari (Shadow Reading)',
    loopDrillBtn: 'Ulang Qari 3×',
    stopDrillBtn: 'Hentikan Ulangan',
  },
  en: {
    title: 'TajweedFormer (On-Device)',
    subtitle: 'On-device Quran recitation recognition (offline after first download).',
    start: 'Start Listening',
    stop: 'Stop',
    loading: 'Preparing model…',
    listening: 'Listening…',
    sample: 'Play Sample Clip',
    diagnose: 'Diagnose SDK',
    liveCheck: 'Check Engine Vectors',
    notConfigured: 'Add VITE_QURANLAB_KEY (web key qlk_v1_...) to .env.local to enable TajweedFormer.',
    wrongKeyType: 'VITE_QURANLAB_KEY holds a setup/assistant token instead of a web SDK key (qlk_v1_...). Update VITE_QURANLAB_KEY in Settings > Secrets.',
    settledLabel: 'Heard',
    reviewHeading: 'This may need another look',
    allClear: 'No spots flagged on this take (strict preset).',
    disclaimer: 'Automatic tajweed feedback can be wrong. It does not replace a qualified teacher.',
    sampleRunning: 'Running sample clip…',
    wordPrefix: 'Word',
    expected: 'Expected',
    heard: 'Heard',
    unvalidated: 'not validated yet',
    tutorHeading: 'AI Tutor',
    tutorNote: 'Explains confirmed TajweedFormer findings — not a re-judgement or ruling.',
    tutorLoading: 'Preparing coaching tips…',
    tutorUnavailable: 'AI Tutor is unavailable right now. TajweedFormer results and Mushaf highlights remain active.',
    modeSilent: 'Silent',
    modeGuided: 'Guided',
    modeInteractive: 'Interactive',
    playQari: 'Qari Example',
    fallbackBadge: 'Text Fallback (OpenRouter)',
    awaitingRepeat: 'Repeat this spot and wait for the next check.',
    askPlaceholder: 'Ask about this feedback…',
    askSend: 'Ask',
    qariFallbackBtn: 'Switch to Qari Shadow-Reading',
    loopDrillBtn: 'Loop Qari 3×',
    stopDrillBtn: 'Stop Loop',
  },
  ar: {
    title: 'TajweedFormer (على الجهاز)',
    subtitle: 'التعرّف على التلاوة محلياً على جهازك (دون اتصال بعد التحميل الأول).',
    start: 'ابدأ الاستماع',
    stop: 'إيقاف',
    loading: 'جارٍ تجهيز النموذج…',
    listening: 'جارٍ الاستماع…',
    sample: 'تشغيل مقطع تجريبي',
    diagnose: 'تشخيص SDK',
    liveCheck: 'فحص متجهات المحرّك',
    notConfigured: 'أضف VITE_QURANLAB_KEY (مفتاح الويب qlk_v1_...) في .env.local لتفعيل TajweedFormer.',
    wrongKeyType: 'يحتوي VITE_QURANLAB_KEY على رمز إعداد بدلاً من مفتاح SDK للويب (qlk_v1_...). حدّثه في الإعدادات.',
    settledLabel: 'ما سُمع',
    reviewHeading: 'قد يحتاج هذا الموضع إلى مراجعة',
    allClear: 'لم تُحدَّد مواضع للمراجعة في هذه التلاوة (الإعداد strict).',
    disclaimer: 'قد يخطئ التقييم الآلي للتجويد، ولا يُغني عن معلّم متقن.',
    sampleRunning: 'جارٍ تشغيل المقطع التجريبي…',
    wordPrefix: 'كلمة',
    expected: 'الأصل',
    heard: 'المسموع',
    unvalidated: 'قيد التحقق',
    tutorHeading: 'المعلّم الذكي',
    tutorNote: 'يشرح النتائج المؤكدة من TajweedFormer فقط دون إعادة تقييم أو إصدار حكم شرعي.',
    tutorLoading: 'جارٍ إعداد نصائح التدريب…',
    tutorUnavailable: 'المعلّم الذكي غير متاح حالياً. تظل نتائج TajweedFormer وتظليل المصحف فعّالين.',
    modeSilent: 'صامت',
    modeGuided: 'موجّه',
    modeInteractive: 'تفاعلي',
    playQari: 'مثال قارئ',
    fallbackBadge: 'نص بديل (OpenRouter)',
    awaitingRepeat: 'أعد القراءة وانتظر الفحص التالي.',
    askPlaceholder: 'اسأل حول هذه الملاحظة…',
    askSend: 'إرسال',
    qariFallbackBtn: 'الانتقال إلى التلاوة خلف القارئ',
    loopDrillBtn: 'تكرار القارئ 3×',
    stopDrillBtn: 'إيقاف التكرار',
  },
} as const;

const CLASS_LABELS: Record<string, string> = {
  vowel_sub: 'vowel change',
  vowel_del: 'vowel missed',
  vowel_ins: 'extra vowel',
  short_to_long: 'vowel lengthened',
  long_to_short: 'vowel shortened',
  cons_sub: 'letter change',
  cons_del: 'letter missed',
};

export const TajweedFormerPanel = forwardRef<TajweedFormerPanelHandle, TajweedFormerPanelProps>(({
  surahNumber,
  ayahNumber,
  autoRunSample = false,
  contextLabel,
  onEngineResult,
  onLiveFollow,
  onLivePreview,
  onListeningChange,
  onStartQariFallback,
  onDrillLogged,
  onStatusChange,
  onOrchestratorSnapshot,
}, ref) => {
  const { language } = useApp();
  const c = COPY[language] ?? COPY.id;

  const keyIssue = getQuranLabKeyIssue();
  const configured = isQuranLabConfigured();
  const keyWarningMsg =
    keyIssue === 'wrong_token_type' || keyIssue === 'invalid_format'
      ? c.wrongKeyType
      : c.notConfigured;
  const showSampleControl =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' && window.location.search.includes('quranlab-sample'));

  const [status, setStatus] = useState<'idle' | 'loading' | 'listening' | 'finishing'>('idle');
  const [settledText, setSettledText] = useState('');
  const [tentativeText, setTentativeText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineResult, setEngineResult] = useState<EngineResult | null>(null);
  const [policyMode, setPolicyMode] = useState<FeedbackPolicyMode>('interactive');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [orchSnap, setOrchSnap] = useState<OrchestratorSnapshot | null>(null);
  const [questionDraft, setQuestionDraft] = useState('');
  const [diagnosis, setDiagnosis] = useState<TajweedDiagnosis | null>(null);
  const [liveCheck, setLiveCheck] = useState<LiveCheckReport | null>(null);
  const [liveCheckRunning, setLiveCheckRunning] = useState(false);
  const [liveCheckProgress, setLiveCheckProgress] = useState('');
  const [activeClipName, setActiveClipName] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [hiddenNotice, setHiddenNotice] = useState(false);
  const [loopActive, setLoopActive] = useState(false);

  const sessionRef = useRef<TajweedSession | null>(null);
  const finishPromiseRef = useRef<ReturnType<TajweedSession['finish']> | null>(null);
  const autoRanRef = useRef(false);
  const activeRunIdRef = useRef(0);
  const orchestratorRef = useRef<TahsinFeedbackOrchestrator | null>(null);
  const qariAudioRef = useRef<HTMLAudioElement | null>(null);
  const loopRemainingRef = useRef(0);
  const onLiveFollowRef = useRef(onLiveFollow);
  onLiveFollowRef.current = onLiveFollow;
  const onLivePreviewRef = useRef(onLivePreview);
  onLivePreviewRef.current = onLivePreview;
  const onListeningChangeRef = useRef(onListeningChange);
  onListeningChangeRef.current = onListeningChange;
  const onOrchestratorSnapshotRef = useRef(onOrchestratorSnapshot);
  onOrchestratorSnapshotRef.current = onOrchestratorSnapshot;

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    const orch = new TahsinFeedbackOrchestrator({
      mode: policyMode,
      language,
      surahNumber,
      surahName,
      ayahNumber,
      voiceEnabled,
      onStateChange: (snap) => {
        setOrchSnap(snap);
        onOrchestratorSnapshotRef.current?.(snap);
      },
    });
    orchestratorRef.current = orch;
    const initSnap = orch.getSnapshot();
    setOrchSnap(initSnap);
    onOrchestratorSnapshotRef.current?.(initSnap);
    return () => {
      orch.destroy();
      orchestratorRef.current = null;
      loopRemainingRef.current = 0;
      if (qariAudioRef.current) {
        qariAudioRef.current.pause();
        qariAudioRef.current = null;
      }
    };
    // Initialize orchestrator once on mount; context updates sync below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    orchestratorRef.current?.setContext(surahNumber, ayahNumber, surahName);
  }, [surahNumber, ayahNumber]);

  useEffect(() => {
    orchestratorRef.current?.setMode(policyMode);
  }, [policyMode]);

  useEffect(() => {
    orchestratorRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    orchestratorRef.current?.setVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

  // Stop active take if page becomes hidden (per ref/web.md)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && sessionRef.current) {
        const sess = sessionRef.current;
        sessionRef.current = null;
        sess.cancel().catch(() => {});
        orchestratorRef.current?.handleMicInterruption('Tab hidden while listening.');
        setStatus('idle');
        setHiddenNotice(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (sessionRef.current) {
        sessionRef.current.cancel().catch(() => {});
        sessionRef.current = null;
      }
    };
  }, []);

  const runTake = useCallback(
    async (clip?: TajweedClip) => {
      if (!configured) {
        setErrorMsg(keyWarningMsg);
        return;
      }

      const runId = ++activeRunIdRef.current;
      const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
      setErrorMsg(null);
      setEngineResult(null);
      onEngineResult?.(null, { surahNumber, ayahNumber });
      setSettledText('');
      setTentativeText('');
      onLivePreviewRef.current?.({ settled: '', tentative: '' });
      setHiddenNotice(false);
      setActiveClipName(clip ? clip.name : null);
      setStatus('loading');
      orchestratorRef.current?.startSession(surahNumber, ayahNumber, surahName);

      try {
        const client = await getTajweedClient();
        await client.prefetch({
          onProgress: ({ bytesDone, bytesTotal }) => {
            if (bytesTotal > 0 && runId === activeRunIdRef.current) {
              setDownloadPct(Math.round((bytesDone / bytesTotal) * 100));
            }
          },
        });
        setDownloadPct(null);

        const model = await getTajweedModel();
        if (runId !== activeRunIdRef.current) return;

        const session = await startTajweedListen(model, {
          from: clip,
          endOnSilenceMs: 1500,
          pace: clip ? 'fast' : undefined,
        });
        sessionRef.current = session;
        finishPromiseRef.current = null;
        setStatus('listening');
        onListeningChangeRef.current?.(true);

        let latestFinalText = '';
        for await (const chunk of session.chunks) {
          if (runId !== activeRunIdRef.current) break;
          const decoded = chunk.decoded;
          const settledTokens = decoded.tokens
            .slice(0, decoded.settled)
            .map((t) => t.name)
            .join('');
          const tailTokens = decoded.tokens
            .slice(decoded.settled)
            .map((t) => t.name)
            .join('');
          if (decoded.tokens.length > 0) {
            setSettledText(settledTokens);
            setTentativeText(decoded.isFinal ? '' : tailTokens);
            if (!clip) {
              onLivePreviewRef.current?.({
                settled: settledTokens,
                tentative: decoded.isFinal ? '' : tailTokens,
              });
            }
          } else {
            const settledFallback = decoded.isFinal ? decoded.text : '';
            const tentativeFallback = decoded.isFinal ? '' : decoded.text;
            setSettledText(settledFallback);
            setTentativeText(tentativeFallback);
            if (!clip) {
              onLivePreviewRef.current?.({
                settled: settledFallback,
                tentative: tentativeFallback,
              });
            }
          }
          // Soft positional word-follow ONLY (never used to flag or judge recitation)
          const livePosText = (decoded.text || settledTokens || '').trim();
          if (livePosText && !clip) {
            onLiveFollowRef.current?.(livePosText);
          }
          if (decoded.isFinal) {
            latestFinalText = decoded.text;
          }
        }

        if (runId !== activeRunIdRef.current) return;
        onListeningChangeRef.current?.(false);
        setStatus('finishing');
        const finishPromise = finishPromiseRef.current ?? session.finish();
        finishPromiseRef.current = finishPromise;
        const takeHeads = await finishPromise;
        sessionRef.current = null;
        finishPromiseRef.current = null;

        // Report known ayah range for live takes (never build a custom ayah search)
        if (!clip && surahNumber > 0 && ayahNumber > 0) {
          try {
            session.reportRecited(surahNumber, ayahNumber, ayahNumber);
          } catch {
            // ignore reporting errors silently
          }
        }

        // Run documented feedback engine after take ends ONLY when calibration & reference exist
        if (!clip && model.calibration && model.reference) {
          const heads = extractEngineHeads(takeHeads);
          const refInput = await loadReferenceInput(model, surahNumber, ayahNumber);
          if (heads && refInput) {
            const ctxName = model.defaultContext;
            if (model.calibration.context(ctxName)) {
              const res = runFeedbackEngine(
                heads,
                model.calibration.text,
                refInput,
                { context: ctxName, sitePreset: 'strict', maddPreset: 'strict', wordPreset: 'strict' },
                (id) => model.tokens.name(id)
              );
              setEngineResult(res);
              onEngineResult?.(res, { surahNumber, ayahNumber });

              // Push validated engine result through the Feedback Orchestrator:
              // immediate Mushaf update + pause-gated Gemini Voice Tutor with OpenRouter text fallback.
              const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
              orchestratorRef.current?.ingestEngineResult({
                result: res,
                surahNumber,
                ayahNumber,
                surahName,
              });
              orchestratorRef.current?.setNaturalPause(true);
            }
          }
        }

        if (clip) {
          const diag = await client.diagnose();
          setDiagnosis(diag);
          console.info('[QuranLab] sampleClip final text:', latestFinalText);
          console.info('[QuranLab] diagnose:', diag);
        }
      } catch (err) {
        if (runId === activeRunIdRef.current) {
          setErrorMsg(formatTajweedError(err));
          orchestratorRef.current?.handleMicInterruption(formatTajweedError(err));
        }
      } finally {
        if (runId === activeRunIdRef.current) {
          sessionRef.current = null;
          finishPromiseRef.current = null;
          onListeningChangeRef.current?.(false);
          onLivePreviewRef.current?.({ settled: '', tentative: '' });
          setStatus('idle');
          setDownloadPct(null);
        }
      }
    },
    [ayahNumber, configured, keyWarningMsg, onEngineResult, surahNumber]
  );

  const handleStop = async () => {
    const sess = sessionRef.current;
    if (!sess) return;
    setStatus('finishing');
    try {
      const finishPromise = finishPromiseRef.current ?? sess.finish();
      finishPromiseRef.current = finishPromise;
      await finishPromise;
    } catch {
      // session may already be closed
    }
  };

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  useEffect(() => {
    onStatusChangeRef.current?.(status, errorMsg);
  }, [status, errorMsg]);

  useImperativeHandle(ref, () => ({
    start: () => {
      if (status === 'idle') void runTake();
    },
    stop: () => {
      if (sessionRef.current) void handleStop();
    },
    toggle: () => {
      if (status === 'listening' || sessionRef.current) {
        void handleStop();
      } else if (status === 'idle') {
        void runTake();
      }
    },
    setVoiceEnabled: (enabled: boolean) => {
      setVoiceEnabled(enabled);
    },
  }));

  const handleRunSample = useCallback(async () => {
    try {
      setErrorMsg(null);
      setStatus('loading');
      const model = await getTajweedModel();
      const clip = model.sampleClips[0];
      if (!clip) {
        setErrorMsg('No sample clip bundled with this model.');
        setStatus('idle');
        return;
      }
      await runTake(clip);
    } catch (err) {
      setErrorMsg(formatTajweedError(err));
      setStatus('idle');
    }
  }, [runTake]);

  const handleDiagnose = async () => {
    try {
      setErrorMsg(null);
      const diag = await runTajweedDiagnose();
      setDiagnosis(diag);
      console.info('[QuranLab] diagnose:', diag);
    } catch (err) {
      setErrorMsg(formatTajweedError(err));
    }
  };

  const handleRunLiveCheck = async () => {
    if (liveCheckRunning) return;
    setErrorMsg(null);
    setLiveCheck(null);
    setLiveCheckRunning(true);
    setLiveCheckProgress('');
    try {
      const report = await runEngineVectorsLiveCheck({
        onProgress: (p) => setLiveCheckProgress(p.label),
      });
      setLiveCheck(report);
      console.info(
        report.skipped
          ? `[QuranLab] live check: ${report.skipped}`
          : `[QuranLab] live check: tested=${report.tested}, passed=${report.passed}, failed=${report.failed}, skipped=${report.skippedCases}`,
        report
      );
    } catch (err) {
      setErrorMsg(formatTajweedError(err));
      console.error('[QuranLab] live check failed:', err);
    } finally {
      setLiveCheckRunning(false);
      setLiveCheckProgress('');
    }
  };

  useEffect(() => {
    if (autoRunSample && showSampleControl && configured && !autoRanRef.current) {
      autoRanRef.current = true;
      handleRunSample();
    }
  }, [autoRunSample, configured, handleRunSample, showSampleControl]);

  const stopQariAudio = () => {
    loopRemainingRef.current = 0;
    setLoopActive(false);
    if (qariAudioRef.current) {
      qariAudioRef.current.pause();
      qariAudioRef.current = null;
    }
  };

  const handlePlayQariExample = (urls: string[], loops = 1) => {
    if (loops > 1 && loopActive) {
      stopQariAudio();
      return;
    }
    const targetUrls = urls.length > 0 ? urls : getVerifiedAyahAudioUrls(surahNumber, ayahNumber);
    const first = targetUrls[0];
    if (!first) return;
    stopQariAudio();
    loopRemainingRef.current = Math.max(0, loops - 1);
    if (loops > 1) {
      setLoopActive(true);
      onDrillLogged?.({ surahNumber, ayahNumber, loops });
    }
    const playUrl = (urlIdx: number) => {
      const url = targetUrls[urlIdx];
      if (!url) {
        stopQariAudio();
        return;
      }
      const audio = new Audio(url);
      qariAudioRef.current = audio;
      audio.onended = () => {
        if (qariAudioRef.current !== audio) return;
        if (loopRemainingRef.current > 0) {
          loopRemainingRef.current -= 1;
          playUrl(0);
        } else {
          stopQariAudio();
        }
      };
      audio.onerror = () => {
        if (qariAudioRef.current !== audio) return;
        if (urlIdx + 1 < targetUrls.length) {
          playUrl(urlIdx + 1);
        } else {
          stopQariAudio();
        }
      };
      audio.play().catch(() => stopQariAudio());
    };
    playUrl(0);
  };

  const triggerShadowReadingFallback = (loopCount = 3) => {
    if (onStartQariFallback) {
      onStartQariFallback(surahNumber, ayahNumber, loopCount);
      return;
    }
    handlePlayQariExample(getVerifiedAyahAudioUrls(surahNumber, ayahNumber), loopCount);
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = questionDraft.trim();
    if (!q || !orchestratorRef.current) return;
    setQuestionDraft('');
    await orchestratorRef.current.askLearnerQuestion(q);
  };

  const tutorResponse = orchSnap?.activeTutorResponse ?? null;
  const tutorLoading = Boolean(orchSnap?.tutorInFlight);
  const tutorUnavailable = Boolean(!tutorLoading && !tutorResponse && orchSnap?.lastError && policyMode !== 'silent' && engineResult);

  const totalFlags = engineResult
    ? engineResult.activeSiteFlags.length +
      engineResult.activeMaddFlags.length +
      engineResult.activeQalqalahFlags.length +
      engineResult.activeGeminationFlags.length +
      engineResult.activeWordFlags.length
    : 0;

  return (
    <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {c.title}
            {contextLabel ? ` · ${contextLabel}` : ''}
          </h3>
          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-0.5">{c.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status === 'listening' ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>{c.stop}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={status !== 'idle' || !configured}
              onClick={() => runTake()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50 transition-colors"
            >
              {status === 'loading' || status === 'finishing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>
                {status === 'loading'
                  ? downloadPct !== null
                    ? `${c.loading} ${downloadPct}%`
                    : c.loading
                  : c.start}
              </span>
            </button>
          )}

          {showSampleControl && (
            <>
              <button
                type="button"
                disabled={status !== 'idle' || !configured}
                onClick={handleRunSample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] px-3 py-2 text-xs font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-[#F3F6F4] dark:hover:bg-[#1B2420] disabled:opacity-50 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{c.sample}</span>
              </button>
              <button
                type="button"
                disabled={!configured}
                onClick={handleDiagnose}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] px-3 py-2 text-xs font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-[#F3F6F4] dark:hover:bg-[#1B2420] disabled:opacity-50 transition-colors"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>{c.diagnose}</span>
              </button>
              <button
                type="button"
                disabled={status !== 'idle' || !configured || liveCheckRunning}
                onClick={handleRunLiveCheck}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] px-3 py-2 text-xs font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-[#F3F6F4] dark:hover:bg-[#1B2420] disabled:opacity-50 transition-colors"
              >
                {liveCheckRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ClipboardCheck className="w-3.5 h-3.5" />
                )}
                <span>{liveCheckRunning ? liveCheckProgress || c.liveCheck : c.liveCheck}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!configured && (
        <div className="space-y-2 rounded-xl text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2.5">
          <p>{keyWarningMsg}</p>
          <button
            type="button"
            onClick={() => triggerShadowReadingFallback(3)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0B3E26] transition-colors"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{c.qariFallbackBtn}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="space-y-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2.5 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 ps-6">
            <button
              type="button"
              onClick={() => triggerShadowReadingFallback(3)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0B3E26] transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{c.qariFallbackBtn}</span>
            </button>
          </div>
        </div>
      )}

      {hiddenNotice && (
        <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
          Session ended while tab was hidden. Tap {c.start} to begin a new take.
        </p>
      )}

      {(status === 'listening' || settledText || tentativeText) && (
        <div className="rounded-xl border border-[#E5EAE6] dark:border-[#212C27] bg-[#F8FAF8] dark:bg-[#0D1210] px-3.5 py-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7]">
            <span>
              {activeClipName ? `${c.sampleRunning} (${activeClipName})` : c.settledLabel}
            </span>
            {status === 'listening' && (
              <span className="text-[#0F5132] dark:text-[#7BC49A]">{c.listening}</span>
            )}
          </div>
          <p
            dir="rtl"
            data-testid="quranlab-heard"
            className="font-arabic text-xl leading-relaxed text-[#17211C] dark:text-[#EEF2EE] min-h-[2rem]"
          >
            <span>{settledText}</span>
            {tentativeText && (
              <span className="opacity-55 italic"> {tentativeText}</span>
            )}
          </p>
        </div>
      )}

      {engineResult && (
        <div className="rounded-xl border border-[#E5EAE6] dark:border-[#212C27] bg-[#F8FAF8] dark:bg-[#0D1210] px-3.5 py-3 space-y-2">
          {totalFlags === 0 ? (
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{c.allClear}</span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {c.reviewHeading}
                </p>
                <button
                  type="button"
                  onClick={() => triggerShadowReadingFallback(3)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                >
                  <Repeat className="w-3 h-3" />
                  <span>{loopActive ? c.stopDrillBtn : c.loopDrillBtn}</span>
                </button>
              </div>
              <ul className="space-y-1 text-xs text-[#4F5E56] dark:text-[#C4D0C9]">
                {engineResult.activeSiteFlags.map((flag) => (
                  <li key={`site-${flag.siteIndex}-${flag.siteClass}`}>
                    {c.wordPrefix} {flag.word + 1}: {CLASS_LABELS[flag.siteClass] ?? flag.siteClass}
                    {' '}({flag.label})
                    {!flag.isValidated ? ` · ${c.unvalidated}` : ''}
                  </li>
                ))}
                {engineResult.activeMaddFlags.map((flag) => (
                  <li key={`madd-${flag.unitIndex}`}>
                    {c.wordPrefix} {flag.word + 1}: madd ({flag.maddClass}) — {c.expected}{' '}
                    {flag.expected.join('/')} {c.heard} {flag.heardCount}
                    {!flag.isValidated ? ` · ${c.unvalidated}` : ''}
                  </li>
                ))}
                {engineResult.activeWordFlags.map((flag) => (
                  <li key={`word-${flag.word}`}>
                    {c.wordPrefix} {flag.word + 1}: {flag.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E5EAE6] dark:border-[#212C27]">
        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#F1F5F2] dark:bg-[#19221E]" role="group" aria-label="Feedback policy mode">
          {(['silent', 'guided', 'interactive'] as FeedbackPolicyMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setPolicyMode(m)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                policyMode === m
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-white'
              }`}
            >
              {m === 'silent' ? c.modeSilent : m === 'guided' ? c.modeGuided : c.modeInteractive}
            </button>
          ))}
        </div>

        {policyMode !== 'silent' && (
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#0F5132] dark:hover:text-[#7BC49A]"
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
          </button>
        )}
      </div>

      {policyMode !== 'silent' && (tutorLoading || tutorResponse || tutorUnavailable) && (
        <div className="rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F4F8F5] dark:bg-[#141D18] px-3.5 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
              <Sparkles className="w-3.5 h-3.5" />
              {c.tutorHeading}
              {tutorResponse?.isFallback && (
                <span className="text-[10px] font-medium text-amber-800 dark:text-amber-300">
                  · {c.fallbackBadge}
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              {tutorResponse && tutorResponse.exampleAudioUrls.length > 0 && (
                <button
                  type="button"
                  onClick={() => handlePlayQariExample(tutorResponse.exampleAudioUrls)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-[11px] font-medium text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#E9F1EC] dark:hover:bg-[#19221E]"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{c.playQari}</span>
                </button>
              )}
              {tutorLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />}
            </div>
          </div>
          <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.tutorNote}</p>
          {tutorResponse ? (
            <div className="space-y-1.5">
              <p className="text-xs leading-relaxed text-[#17211C] dark:text-[#EEF2EE] whitespace-pre-line">
                {tutorResponse.text}
              </p>
              {tutorResponse.repeatPrompt && (
                <p className="text-[11px] font-medium text-[#0F5132] dark:text-[#7BC49A]">
                  {tutorResponse.repeatPrompt}
                </p>
              )}
              {orchSnap?.awaitingRepeatForKey && (
                <p className="text-[11px] text-[#4F5E56] dark:text-[#9FB0A7]">{c.awaitingRepeat}</p>
              )}
            </div>
          ) : tutorLoading ? (
            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">{c.tutorLoading}</p>
          ) : (
            <p className="text-xs text-amber-800 dark:text-amber-300">{c.tutorUnavailable}</p>
          )}
        </div>
      )}

      {policyMode === 'interactive' && (
        <form onSubmit={handleAskTutor} className="flex items-center gap-2">
          <input
            type="text"
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            placeholder={c.askPlaceholder}
            className="flex-1 min-w-0 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#0D1210] px-3 py-2 text-xs text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
          />
          <button
            type="submit"
            disabled={!questionDraft.trim() || tutorLoading}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0F5132] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{c.askSend}</span>
          </button>
        </form>
      )}

      {showSampleControl && diagnosis && (
        <pre
          data-testid="quranlab-diagnose"
          className="text-[11px] font-mono bg-[#F3F6F4] dark:bg-[#0D1210] border border-[#DCE3DD] dark:border-[#24302A] rounded-xl p-3 overflow-x-auto text-[#17211C] dark:text-[#C4D0C9]"
        >
          {JSON.stringify(diagnosis, null, 2)}
        </pre>
      )}

      {liveCheck && (
        <pre
          data-testid="quranlab-livecheck"
          className="text-[11px] font-mono bg-[#F3F6F4] dark:bg-[#0D1210] border border-[#DCE3DD] dark:border-[#24302A] rounded-xl p-3 overflow-x-auto text-[#17211C] dark:text-[#C4D0C9]"
        >
          {liveCheck.skipped
            ? liveCheck.skipped
            : JSON.stringify(
                {
                  ok: liveCheck.ok,
                  model: `${liveCheck.modelVersion} (${liveCheck.modelBuild.slice(0, 12)})`,
                  contexts: liveCheck.contexts,
                  takes: liveCheck.clipRuns.length,
                  tested: liveCheck.tested,
                  passed: liveCheck.passed,
                  failed: liveCheck.failed,
                  skipped: liveCheck.skippedCases,
                  maxLlrDiff: liveCheck.maxLlrDiff,
                  maxProbDiff: liveCheck.maxProbDiff,
                  maxRatioDiff: liveCheck.maxRatioDiff,
                  failures: liveCheck.failures.slice(0, 12),
                },
                null,
                2
              )}
        </pre>
      )}

      <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.disclaimer}</p>
    </div>
  );
});
TajweedFormerPanel.displayName = 'TajweedFormerPanel';
