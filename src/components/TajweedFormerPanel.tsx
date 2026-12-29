import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mic, Play, Sparkles, Square, Stethoscope } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { generateTutorExplanation } from '../lib/firebaseAiTutor';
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

interface TajweedFormerPanelProps {
  surahNumber: number;
  ayahNumber: number;
  autoRunSample?: boolean;
  contextLabel?: string;
  onEngineResult?: (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => void;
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
    tutorHeading: 'Tutor AI (OpenRouter Free)',
    tutorNote: 'Menjelaskan hasil mesin TajweedFormer — bukan penilaian ulang atau fatwa.',
    tutorLoading: 'Menyiapkan penjelasan latihan…',
    tutorUnavailable: 'Tutor AI (OpenRouter Free) belum dikonfigurasi di server. Hasil mesin TajweedFormer di atas tetap tersedia penuh.',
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
    tutorHeading: 'AI Tutor (OpenRouter Free)',
    tutorNote: 'Explains TajweedFormer engine results — not a re-judgement or ruling.',
    tutorLoading: 'Preparing coaching tips…',
    tutorUnavailable: 'OpenRouter Free AI Tutor is not configured on the server yet. The TajweedFormer engine results above remain fully available.',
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
    tutorHeading: 'المعلّم الذكي (OpenRouter Free)',
    tutorNote: 'يشرح نتائج محرك TajweedFormer فقط دون إعادة تقييم أو إصدار حكم شرعي.',
    tutorLoading: 'جارٍ إعداد نصائح التدريب…',
    tutorUnavailable: 'خدمة المعلّم الذكي (OpenRouter Free) غير مُعدّة على الخادم بعد. نتائج محرك TajweedFormer أعلاه متاحة بالكامل.',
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

export const TajweedFormerPanel: React.FC<TajweedFormerPanelProps> = ({
  surahNumber,
  ayahNumber,
  autoRunSample = false,
  contextLabel,
  onEngineResult,
}) => {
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
  const [tutorText, setTutorText] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorUnavailable, setTutorUnavailable] = useState(false);
  const [diagnosis, setDiagnosis] = useState<TajweedDiagnosis | null>(null);
  const [activeClipName, setActiveClipName] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [hiddenNotice, setHiddenNotice] = useState(false);

  const sessionRef = useRef<TajweedSession | null>(null);
  const finishPromiseRef = useRef<ReturnType<TajweedSession['finish']> | null>(null);
  const autoRanRef = useRef(false);
  const activeRunIdRef = useRef(0);

  // Stop active take if page becomes hidden (per ref/web.md)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && sessionRef.current) {
        const sess = sessionRef.current;
        sessionRef.current = null;
        sess.cancel().catch(() => {});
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
      setErrorMsg(null);
      setEngineResult(null);
      onEngineResult?.(null, { surahNumber, ayahNumber });
      setTutorText('');
      setTutorLoading(false);
      setTutorUnavailable(false);
      setSettledText('');
      setTentativeText('');
      setHiddenNotice(false);
      setActiveClipName(clip ? clip.name : null);
      setStatus('loading');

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
          } else {
            setSettledText(decoded.isFinal ? decoded.text : '');
            setTentativeText(decoded.isFinal ? '' : decoded.text);
          }
          if (decoded.isFinal) {
            latestFinalText = decoded.text;
          }
        }

        if (runId !== activeRunIdRef.current) return;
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

              // Stream pedagogical explanation strictly from the engine's post-take flags
              const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
              setTutorLoading(true);
              generateTutorExplanation(
                {
                  surahName,
                  surahNumber,
                  ayahNumber,
                  language,
                  engineResult: res,
                },
                (partial) => {
                  if (runId === activeRunIdRef.current) {
                    setTutorText(partial);
                  }
                }
              )
                .catch(() => {
                  if (runId === activeRunIdRef.current) {
                    setTutorUnavailable(true);
                  }
                })
                .finally(() => {
                  if (runId === activeRunIdRef.current) {
                    setTutorLoading(false);
                  }
                });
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
        }
      } finally {
        if (runId === activeRunIdRef.current) {
          sessionRef.current = null;
          finishPromiseRef.current = null;
          setStatus('idle');
          setDownloadPct(null);
        }
      }
    },
    [ayahNumber, configured, keyWarningMsg, language, onEngineResult, surahNumber]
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

  useEffect(() => {
    if (autoRunSample && showSampleControl && configured && !autoRanRef.current) {
      autoRanRef.current = true;
      handleRunSample();
    }
  }, [autoRunSample, configured, handleRunSample, showSampleControl]);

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
            </>
          )}
        </div>
      </div>

      {!configured && (
        <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
          {keyWarningMsg}
        </p>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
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
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {c.reviewHeading}
              </p>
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

      {(tutorLoading || tutorText || tutorUnavailable) && (
        <div className="rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F4F8F5] dark:bg-[#141D18] px-3.5 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
              <Sparkles className="w-3.5 h-3.5" />
              {c.tutorHeading}
            </span>
            {tutorLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />}
          </div>
          <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.tutorNote}</p>
          {tutorText ? (
            <p className="text-xs leading-relaxed text-[#17211C] dark:text-[#EEF2EE] whitespace-pre-line">
              {tutorText}
            </p>
          ) : tutorLoading ? (
            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">{c.tutorLoading}</p>
          ) : (
            <p className="text-xs text-amber-800 dark:text-amber-300">{c.tutorUnavailable}</p>
          )}
        </div>
      )}

      {showSampleControl && diagnosis && (
        <pre
          data-testid="quranlab-diagnose"
          className="text-[11px] font-mono bg-[#F3F6F4] dark:bg-[#0D1210] border border-[#DCE3DD] dark:border-[#24302A] rounded-xl p-3 overflow-x-auto text-[#17211C] dark:text-[#C4D0C9]"
        >
          {JSON.stringify(diagnosis, null, 2)}
        </pre>
      )}

      <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.disclaimer}</p>
    </div>
  );
};
