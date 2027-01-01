import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Crown, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { EngineResult } from '../lib/tajweedEngine';
import { MUSHAF_HIGHLIGHT_SWATCHES } from '../lib/wordHighlight';
import { TajweedFormerPanel } from './TajweedFormerPanel';
import { NabrTahsinPanel, type NabrWordHighlightState } from './NabrTahsinPanel';

interface UnifiedTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  contextLabel?: string;
  onEngineResult?: (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => void;
  onNabrWordStatuses?: (state: NabrWordHighlightState | null) => void;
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
  onLiveFollow,
  onListeningChange,
  onStartQariFallback,
  onDrillLogged,
}) => {
  const { isPro, adminProAccess, language } = useApp();
  const [selectedEngine, setSelectedEngine] = useState<'quranlab' | 'nabr'>(
    isPro ? 'nabr' : 'quranlab'
  );
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    setSelectedEngine(isPro ? 'nabr' : 'quranlab');
  }, [isPro]);

  const activeEngine = isPro ? selectedEngine : 'quranlab';
  const pc = PRO_COPY[language] ?? PRO_COPY.id;

  const freeLabel =
    language === 'ar'
      ? 'Quran Lab + المعلّم الذكي'
      : language === 'en'
        ? 'Quran Lab + AI Tutor'
        : 'Quran Lab + Tutor AI';
  const proLabel =
    language === 'ar' ? 'Nabr مباشر (Pro)' : language === 'en' ? 'Nabr Live (Pro)' : 'Nabr Live (Pro)';
  const tierHint =
    language === 'ar'
      ? 'مجاني دائماً: Quran Lab · للمشتركين: Nabr'
      : language === 'en'
        ? 'Free: Quran Lab + OpenRouter Free Tutor · Pro: Nabr Live'
        : 'Gratis: Quran Lab + Tutor OpenRouter Free · Pro: Nabr Live';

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

          {isPro && (
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
              <button
                type="button"
                onClick={() => {
                  setSelectedEngine('nabr');
                  onEngineResult?.(null, { surahNumber, ayahNumber });
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  activeEngine === 'nabr'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {proLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedEngine('quranlab');
                  onNabrWordStatuses?.(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  activeEngine === 'quranlab'
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {freeLabel}
              </button>
            </div>
          )}
        </div>
      </div>

      {activeEngine === 'nabr' ? (
        <NabrTahsinPanel
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
          onWordStatuses={onNabrWordStatuses}
        />
      ) : (
        <TajweedFormerPanel
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
          onEngineResult={onEngineResult}
          onLiveFollow={onLiveFollow}
          onListeningChange={onListeningChange}
          onStartQariFallback={onStartQariFallback}
          onDrillLogged={onDrillLogged}
        />
      )}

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
