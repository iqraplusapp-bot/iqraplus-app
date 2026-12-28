import React, { useEffect, useState } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { TajweedFormerPanel } from './TajweedFormerPanel';
import { NabrTahsinPanel } from './NabrTahsinPanel';

interface UnifiedTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  contextLabel?: string;
}

/**
 * Primary Tahsin AI router for all learning features (Ta'lim, Tadarus, Tahfidz):
 * - Free accounts: Quran Lab TajweedFormer (on-device, always free) + Firebase AI Logic Tutor.
 * - Pro accounts: Nabr Live (via secure server-side proxy) by default, with free access to
 *   Quran Lab TajweedFormer so NPL-1.3 free-access terms are always respected.
 */
export const UnifiedTahsinPanel: React.FC<UnifiedTahsinPanelProps> = ({
  surahNumber,
  ayahNumber,
  contextLabel,
}) => {
  const { isPro, language } = useApp();
  const [selectedEngine, setSelectedEngine] = useState<'quranlab' | 'nabr'>(
    isPro ? 'nabr' : 'quranlab'
  );

  useEffect(() => {
    setSelectedEngine(isPro ? 'nabr' : 'quranlab');
  }, [isPro]);

  const activeEngine = isPro ? selectedEngine : 'quranlab';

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
        ? 'Free: Quran Lab + Firebase AI Logic Tutor · Pro: Nabr Live'
        : 'Gratis: Quran Lab + Tutor Firebase AI Logic · Pro: Nabr Live';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7]">
          {isPro ? (
            <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
          )}
          <span>{tierHint}</span>
        </span>

        {isPro && (
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            <button
              type="button"
              onClick={() => setSelectedEngine('nabr')}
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
              onClick={() => setSelectedEngine('quranlab')}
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

      {activeEngine === 'nabr' ? (
        <NabrTahsinPanel
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
        />
      ) : (
        <TajweedFormerPanel
          surahNumber={surahNumber}
          ayahNumber={ayahNumber}
          contextLabel={contextLabel}
        />
      )}
    </div>
  );
};
