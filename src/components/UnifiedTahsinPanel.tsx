import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Crown, Loader2, Mail, Repeat, ShieldCheck, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import type { EngineResult } from '../lib/tajweedEngine';
import {
  TahsinFeedbackOrchestrator,
  type OrchestratorSnapshot,
} from '../lib/tahsinFeedbackOrchestrator';
import { MUSHAF_HIGHLIGHT_SWATCHES } from '../lib/wordHighlight';
import { TajweedFormerPanel, type TajweedFormerPanelHandle } from './TajweedFormerPanel';
import { NabrTahsinPanel, type NabrWordHighlightState } from './NabrTahsinPanel';
import {
  TilawaTahsinPanel,
  type TilawaTahsinPanelHandle,
  type TilawaWordHighlightState,
} from './TilawaTahsinPanel';

interface UnifiedTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  contextLabel?: string;
  onEngineResult?: (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => void;
  onNabrWordStatuses?: (state: NabrWordHighlightState | null) => void;
  onTilawaWordStatuses?: (state: TilawaWordHighlightState | null) => void;
  onLiveFollow?: (heardText: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onStartQariFallback?: (surahNumber: number, ayahNumber: number, loopCount?: number) => void;
  onDrillLogged?: (info: { surahNumber: number; ayahNumber: number; loops: number }) => void;
}

const SUPPORT_EMAIL = 'iqraplusapp@gmail.com';

const PRO_COPY = {
  id: {
    compareToggle: 'Bandingkan Free & Pro',
    freeTitle: 'Gratis (Selalu Gratis)',
    freeItems: [
      'Quran Lab TajweedFormer langsung di perangkat (offline setelah unduhan pertama)',
      'Penandaan kata pasca-baca berbasis mesin TajweedFormer',
      'Tutor penjelasan latihan via OpenRouter Free (bila aktif di server)',
    ],
    proTitle: 'iqra+ Pro (Nabr Live)',
    proItems: [
      'Semua fitur Gratis tetap tersedia tanpa batas',
      'Koreksi bacaan Nabr Live real-time kata demi kata via proxy server aman',
      'Pelacakan kata langsung di dalam mushaf selama membaca',
    ],
    ctaNote: 'Aktivasi paket Pro saat ini dikelola secara resmi melalui tim iqra+.',
    ctaButton: 'Hubungi iqraplusapp@gmail.com',
  },
  en: {
    compareToggle: 'Compare Free & Pro',
    freeTitle: 'Free (Always Free)',
    freeItems: [
      'Quran Lab TajweedFormer on-device engine (offline after first download)',
      'Post-take word highlighting driven directly by TajweedFormer flags',
      'Practice explanation tutor via OpenRouter Free (when configured on server)',
    ],
    proTitle: 'iqra+ Pro (Nabr Live)',
    proItems: [
      'Full unlimited access to all Free features',
      'Nabr Live real-time word-by-word checking via secure server proxy',
      'Live word tracking directly inside the mushaf while reciting',
    ],
    ctaNote: 'Pro tier activation is currently managed directly by the iqra+ team.',
    ctaButton: 'Contact iqraplusapp@gmail.com',
  },
  ar: {
    compareToggle: 'قارن بين المجاني وPro',
    freeTitle: 'مجاني (مجاني دائماً)',
    freeItems: [
      'محرك Quran Lab TajweedFormer على الجهاز (يعمل دون إنترنت بعد التحميل الأول)',
      'تظليل الكلمات بعد القراءة اعتماداً على مؤشرات TajweedFormer فقط',
      'معلّم شرح التدريب عبر OpenRouter Free (عند إعداده على الخادم)',
    ],
    proTitle: 'iqra+ Pro (Nabr مباشر)',
    proItems: [
      'تبقى جميع مزايا الباقة المجانية متاحة بالكامل',
      'فحص Nabr المباشر كلمة بكلمة عبر خادم آمن',
      'تتبّع مباشر للكلمات داخل المصحف أثناء التلاوة',
    ],
    ctaNote: 'يُفعّل اشتراك Pro حالياً عبر فريق iqra+ مباشرة.',
    ctaButton: 'تواصل عبر iqraplusapp@gmail.com',
  },
} as const;

/**
 * Primary Tahsin AI router for all ayah-backed learning features (Ta'lim, Tadarus, Tahfidz):
 * - Free accounts: Quran Lab TajweedFormer (on-device, always free) + OpenRouter Free Tutor.
 * - Pro accounts: Nabr Live (via secure server-side proxy) by default, with free access to
 *   Quran Lab TajweedFormer so NPL-1.3 free-access terms are always respected.
 */
export const UnifiedTahsinPanel: React.FC<UnifiedTahsinPanelProps> = ({
  surahNumber,
  ayahNumber,
  contextLabel,
  onEngineResult,
  onNabrWordStatuses,
  onTilawaWordStatuses,
  onLiveFollow,
  onListeningChange,
  onStartQariFallback,
  onDrillLogged,
}) => {
  const { isPro, adminProAccess, language } = useApp();
  const [selectedEngine, setSelectedEngine] = useState<'quranlab' | 'nabr' | 'tilawa'>(
    isPro ? 'nabr' : 'quranlab'
  );
  const [showCompare, setShowCompare] = useState(false);
  const [nabrTutorSnap, setNabrTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [tfTutorSnap, setTfTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [tilawaTutorSnap, setTilawaTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [tutorVoice, setTutorVoice] = useState(true);
  const [dismissedEventId, setDismissedEventId] = useState<string | null>(null);
  const nabrOrchRef = useRef<TahsinFeedbackOrchestrator | null>(null);
  const nabrLatestRef = useRef<NabrWordHighlightState | null>(null);
  const nabrPrevStatusRef = useRef<'idle' | 'connecting' | 'listening' | 'reconnecting'>('idle');
  const tfPanelRef = useRef<TajweedFormerPanelHandle | null>(null);
  const tilawaPanelRef = useRef<TilawaTahsinPanelHandle | null>(null);

  useEffect(() => {
    if (!isPro && selectedEngine === 'nabr') {
      setSelectedEngine('quranlab');
    }
  }, [isPro, selectedEngine]);

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'interactive',
      language,
      surahNumber,
      surahName,
      ayahNumber,
      voiceEnabled: tutorVoice,
      dedupeCooldownMs: 12000,
      onStateChange: (snap) => setNabrTutorSnap(snap),
    });
    nabrOrchRef.current = orch;
    setNabrTutorSnap(orch.getSnapshot());
    return () => {
      orch.destroy();
      nabrOrchRef.current = null;
    };
    // Initialize once on mount; sync language/voice/context in effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    nabrOrchRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    nabrOrchRef.current?.setVoiceEnabled(tutorVoice);
    tfPanelRef.current?.setVoiceEnabled(tutorVoice);
    tilawaPanelRef.current?.setVoiceEnabled(tutorVoice);
  }, [tutorVoice]);

  useEffect(() => {
    const surahName = SURAHS.find((s) => s.number === surahNumber)?.name ?? `Surah ${surahNumber}`;
    nabrOrchRef.current?.setContext(surahNumber, ayahNumber, surahName);
  }, [surahNumber, ayahNumber]);

  const handleNabrStatuses = useCallback(
    (state: NabrWordHighlightState | null) => {
      nabrLatestRef.current = state;
      onNabrWordStatuses?.(state);
      if (!state) {
        setDismissedEventId(null);
        nabrOrchRef.current?.cancel();
        return;
      }
      const orch = nabrOrchRef.current;
      if (!orch) return;
      const anchorSurah = state.position?.chapter ?? state.surahNumber;
      const anchorAyah = state.position?.verse ?? state.startAyah;
      const surahName = SURAHS.find((s) => s.number === anchorSurah)?.name ?? `Surah ${anchorSurah}`;
      const curSnap = orch.getSnapshot();
      if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
        orch.startSession(anchorSurah, anchorAyah, surahName);
      }
      const ingested = orch.ingestNabrState({ state, surahName });
      if (ingested.length > 0 && state.surahFinished) {
        orch.setNaturalPause(true);
      }
    },
    [onNabrWordStatuses]
  );

  const handleNabrStatusChange = useCallback(
    (st: 'idle' | 'connecting' | 'listening' | 'reconnecting') => {
      const prev = nabrPrevStatusRef.current;
      nabrPrevStatusRef.current = st;
      const orch = nabrOrchRef.current;
      if (!orch) return;
      if (st === 'listening') {
        setDismissedEventId(null);
        orch.setReciting(true);
      } else if (st === 'idle' && prev !== 'idle') {
        orch.setReciting(false);
        const latest = nabrLatestRef.current;
        if (latest && (latest.confirmedKeys.size > 0 || latest.mistakes.length > 0 || latest.skippedKeys.size > 0)) {
          const anchorSurah = latest.position?.chapter ?? latest.surahNumber;
          const anchorAyah = latest.position?.verse ?? latest.startAyah;
          const surahName = SURAHS.find((s) => s.number === anchorSurah)?.name ?? `Surah ${anchorSurah}`;
          const curSnap = orch.getSnapshot();
          if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
            orch.startSession(anchorSurah, anchorAyah, surahName);
          }
          orch.ingestNabrState({ state: latest, surahName, sessionEnded: true });
          orch.setNaturalPause(true);
        }
      }
    },
    []
  );

  const activeEngine: 'quranlab' | 'nabr' | 'tilawa' =
    selectedEngine === 'nabr' && !isPro ? 'quranlab' : selectedEngine;
  const pc = PRO_COPY[language] ?? PRO_COPY.id;

  const freeLabel =
    language === 'ar'
      ? 'Quran Lab + المعلّم الذكي'
      : language === 'en'
        ? 'Quran Lab + AI Tutor'
        : 'Quran Lab + Tutor AI';
  const tilawaLabel =
    language === 'ar' ? 'Tilawa (دون إنترنت)' : language === 'en' ? 'Tilawa (Offline)' : 'Tilawa (Offline)';
  const proLabel =
    language === 'ar' ? 'Nabr مباشر (Pro)' : language === 'en' ? 'Nabr Live (Pro)' : 'Nabr Live (Pro)';
  const tierHint =
    language === 'ar'
      ? 'مجاني: Quran Lab وTilawa · للمشتركين: Nabr'
      : language === 'en'
        ? 'Free: Quran Lab & Tilawa Offline · Pro: Nabr Live'
        : 'Gratis: Quran Lab & Tilawa Offline · Pro: Nabr Live';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7]">
            {isPro ? (
              <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
            )}
            <span>{tierHint}</span>
          </span>
          {adminProAccess && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-3 h-3" />
              <span>Pro Testing Access: Active</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isPro && (
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline"
            >
              <Crown className="w-3 h-3" />
              <span>{pc.compareToggle}</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${showCompare ? 'rotate-180' : ''}`} />
            </button>
          )}

          <div className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            {isPro && (
              <button
                type="button"
                onClick={() => {
                  setSelectedEngine('nabr');
                  onEngineResult?.(null, { surahNumber, ayahNumber });
                  onTilawaWordStatuses?.(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  activeEngine === 'nabr'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {proLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedEngine('quranlab');
                onNabrWordStatuses?.(null);
                onTilawaWordStatuses?.(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                activeEngine === 'quranlab'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#4F5E56] dark:text-[#9FB0A7]'
              }`}
            >
              {freeLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEngine('tilawa');
                onEngineResult?.(null, { surahNumber, ayahNumber });
                onNabrWordStatuses?.(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                activeEngine === 'tilawa'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#4F5E56] dark:text-[#9FB0A7]'
              }`}
            >
              {tilawaLabel}
            </button>
          </div>
        </div>
      </div>

      {activeEngine === 'nabr' ? (
        <NabrTahsinPanel
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
          onWordStatuses={handleNabrStatuses}
          onStatusChange={handleNabrStatusChange}
        />
      ) : activeEngine === 'tilawa' ? (
        <TilawaTahsinPanel
          ref={tilawaPanelRef}
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
          onWordStatuses={onTilawaWordStatuses}
          onOrchestratorSnapshot={setTilawaTutorSnap}
          onStatusChange={(st) => onListeningChange?.(st === 'listening')}
        />
      ) : (
        <TajweedFormerPanel
          ref={tfPanelRef}
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
          onEngineResult={onEngineResult}
          onLiveFollow={onLiveFollow}
          onListeningChange={onListeningChange}
          onStartQariFallback={onStartQariFallback}
          onDrillLogged={onDrillLogged}
          onOrchestratorSnapshot={setTfTutorSnap}
        />
      )}

      {/* End-of-take AI Tutor / Ustadz Review card from Gemini (grounded in active engine output) */}
      {(() => {
        const snap =
          activeEngine === 'nabr'
            ? nabrTutorSnap
            : activeEngine === 'tilawa'
              ? tilawaTutorSnap
              : tfTutorSnap;
        const showCard =
          Boolean(snap?.tutorInFlight) ||
          Boolean(snap?.activeTutorResponse && snap.activeTutorResponse.eventId !== dismissedEventId);
        if (!showCard) return null;
        const engineTitle =
          activeEngine === 'nabr' ? 'Nabr' : activeEngine === 'tilawa' ? 'Tilawa' : 'TajweedFormer';
        const headerLabel =
          language === 'en'
            ? `${engineTitle} → AI Tutor Review · Gemini`
            : language === 'ar'
              ? `${engineTitle} ← مراجعة المعلّم الذكي · Gemini`
              : `${engineTitle} → Ulasan Ustadz AI · Gemini`;
        return (
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] px-3.5 py-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F5132] dark:text-[#8AD1A8] truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{headerLabel}</span>
                {snap?.activeTutorResponse?.isFallback && (
                  <span className="text-[10px] font-normal text-amber-700 dark:text-amber-300">
                    · {language === 'en' ? 'Text' : 'Teks'}
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setTutorVoice((v) => !v)}
                  aria-label={tutorVoice ? 'Mute tutor voice' : 'Unmute tutor voice'}
                  className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#4F5E56] dark:text-[#9FB0A7]"
                >
                  {tutorVoice ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
                {onStartQariFallback && (
                  <button
                    type="button"
                    onClick={() => onStartQariFallback(surahNumber, ayahNumber, 3)}
                    title={language === 'en' ? 'Loop Qari 3×' : language === 'ar' ? 'تكرار القارئ 3×' : 'Ulang Qari 3×'}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8]"
                  >
                    <Repeat className="w-3 h-3" />
                    <span>3×</span>
                  </button>
                )}
                {snap?.activeTutorResponse && (
                  <button
                    type="button"
                    onClick={() => setDismissedEventId(snap.activeTutorResponse!.eventId)}
                    aria-label="Close"
                    className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#4F5E56] dark:text-[#9FB0A7]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {snap?.tutorInFlight && !snap.activeTutorResponse ? (
              <p className="inline-flex items-center gap-1.5 text-[#5E6E66] dark:text-[#8FA097]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>
                  {language === 'en'
                    ? `Preparing Gemini tutor review from ${engineTitle}…`
                    : language === 'ar'
                      ? `جارٍ إعداد مراجعة المعلّم الذكي من ${engineTitle}…`
                      : `Menyiapkan ulasan Ustadz AI · Gemini dari ${engineTitle}…`}
                </span>
              </p>
            ) : (
              snap?.activeTutorResponse && (
                <div className="space-y-0.5 leading-relaxed">
                  <p className="text-[#17211C] dark:text-[#EEF2EE]">{snap.activeTutorResponse.text}</p>
                  {snap.activeTutorResponse.repeatPrompt && (
                    <p className="text-[11px] font-medium text-[#0F5132] dark:text-[#8AD1A8]">
                      {snap.activeTutorResponse.repeatPrompt}
                    </p>
                  )}
                </div>
              )
            )}
          </div>
        );
      })()}

      {/* Unified color legend shared by Nabr Live and TajweedFormer */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 px-1 text-[11px] font-medium">
        {MUSHAF_HIGHLIGHT_SWATCHES.map((item) => {
          const label =
            language === 'ar'
              ? item.key === 'confirmed'
                ? 'صحيح'
                : item.key === 'pending'
                  ? 'جارٍ التتبع'
                  : item.key === 'skipped'
                    ? 'متروك'
                    : 'للمراجعة'
              : language === 'en'
                ? item.key === 'confirmed'
                  ? 'Correct'
                  : item.key === 'pending'
                    ? 'Following'
                    : item.key === 'skipped'
                      ? 'Skipped'
                      : 'Review'
                : item.key === 'confirmed'
                  ? 'Benar'
                  : item.key === 'pending'
                    ? 'Diikuti'
                    : item.key === 'skipped'
                      ? 'Terlewat'
                      : 'Perlu Latihan';
          return (
            <span key={item.key} className={`inline-flex items-center gap-1.5 ${item.textClass}`}>
              <span className={`inline-block w-2.5 h-2.5 rounded-xs ${item.swatchClass}`} />
              <span>{label}</span>
            </span>
          );
        })}
      </div>

      {showCompare && !isPro && (
        <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{pc.freeTitle}</span>
              </div>
              <ul className="space-y-1.5 text-[#4F5E56] dark:text-[#B0BFB7]">
                {pc.freeItems.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                <Crown className="w-4 h-4 shrink-0" />
                <span>{pc.proTitle}</span>
              </div>
              <ul className="space-y-1.5 text-[#4F5E56] dark:text-[#C4D3CB]">
                {pc.proItems.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
            <span>{pc.ctaNote}</span>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Aktivasi iqra+ Pro (Nabr Live)')}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{pc.ctaButton}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
