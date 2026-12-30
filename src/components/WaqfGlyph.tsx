import React from 'react';
import {
  highlightTajwidWords,
  parseAyahWithWaqf,
  WAQF_SIGNS,
  type WaqfInfo,
} from '../lib/tajwid';
import type { AppLanguage } from '../lib/i18n';

/**
 * Renders one or more authentic inline Quranic waqf signs (مـ, لا, ج, صلى, قلى, ∴, س)
 * with consistent typography across platforms and helpful bilingual tooltips.
 */
export const WaqfBadges: React.FC<{
  waqfs: WaqfInfo[];
  language: AppLanguage;
  onSelect?: (w: WaqfInfo) => void;
}> = ({ waqfs, language, onSelect }) => {
  if (!waqfs || waqfs.length === 0) return null;
  return (
    <>
      {waqfs.map((w, idx) => {
        const title = `${w.name[language]} (${w.symbol}): ${w.meaning[language]}`;
        if (onSelect) {
          return (
            <button
              key={`${w.key}-${idx}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(w);
              }}
              title={title}
              aria-label={title}
              className={`waqf-mark ${w.cssClass} border-0 cursor-pointer hover:scale-110 transition-transform`}
            >
              {w.symbol}
            </button>
          );
        }
        return (
          <span
            key={`${w.key}-${idx}`}
            title={title}
            aria-label={title}
            className={`waqf-mark ${w.cssClass}`}
          >
            {w.symbol}
          </span>
        );
      })}
    </>
  );
};

/**
 * Renders a complete Arabic Quran ayah/snippet with optional Tajwid coloring AND
 * crisp, unmistakable Waqf pause marks inline.
 */
export const WaqfArabicText: React.FC<{
  arabic: string;
  language: AppLanguage;
  showTajwid?: boolean;
  onWaqfSelect?: (w: WaqfInfo) => void;
}> = ({ arabic, language, showTajwid = false, onWaqfSelect }) => {
  const parts = parseAyahWithWaqf(arabic);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.kind === 'waqf') {
          return (
            <WaqfBadges
              key={`wq-${idx}`}
              waqfs={part.waqfs}
              language={language}
              onSelect={onWaqfSelect}
            />
          );
        }
        const rule = showTajwid ? highlightTajwidWords(part.text)[0]?.rule : 'normal';
        return (
          <React.Fragment key={`wd-${idx}`}>
            <span className={rule && rule !== 'normal' ? `tajwid-${rule}` : undefined}>
              {part.text}
            </span>
            {part.waqfs.length > 0 && (
              <WaqfBadges waqfs={part.waqfs} language={language} onSelect={onWaqfSelect} />
            )}{' '}
          </React.Fragment>
        );
      })}
    </>
  );
};

/**
 * Compact horizontal legend summarizing all 7 standard Quranic waqf signs.
 */
export const WaqfLegendStrip: React.FC<{
  language: AppLanguage;
  compact?: boolean;
  onSelect?: (w: WaqfInfo) => void;
}> = ({ language, compact = false, onSelect }) => {
  const heading =
    language === 'en' ? 'Waqf Marks' : language === 'ar' ? 'علامات الوقف' : 'Tanda Waqaf';

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6E66] dark:text-[#8FA097]">
        {heading}
      </p>
      <div className={compact ? 'grid grid-cols-2 gap-1.5' : 'flex flex-wrap gap-1.5'}>
        {WAQF_SIGNS.map((w) => {
          const inner = (
            <>
              <span
                className={`inline-flex items-center justify-center min-w-[1.5rem] h-5 px-1 rounded-full font-arabic text-xs font-bold ${w.cssClass}`}
                style={{ marginInline: 0, verticalAlign: 'middle', fontSize: '0.78rem' }}
              >
                {w.symbol}
              </span>
              <span className="truncate text-[11px] font-medium text-[#27342E] dark:text-[#D1DDD6]">
                {w.name[language]}
              </span>
            </>
          );
          const title = `${w.name[language]} (${w.symbol}): ${w.meaning[language]}`;
          if (onSelect) {
            return (
              <button
                key={w.key}
                type="button"
                onClick={() => onSelect(w)}
                title={title}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#E3E9E4] dark:border-[#24302A] hover:border-[#0F5132]/40 transition-colors text-start cursor-pointer"
              >
                {inner}
              </button>
            );
          }
          return (
            <span
              key={w.key}
              title={title}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#E3E9E4] dark:border-[#24302A] cursor-help"
            >
              {inner}
            </span>
          );
        })}
      </div>
    </div>
  );
};
