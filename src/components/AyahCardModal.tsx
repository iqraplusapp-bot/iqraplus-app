import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppLanguage } from '../lib/i18n';

export interface AyahCardPayload {
  surahNumber: number;
  surahName: string;
  surahArabicName?: string;
  ayahNumber: number;
  arabic: string;
  latin?: string;
  translation: string;
}

type CardTheme = 'parchment' | 'emerald';
type CardFormat = 'square' | 'story';

const COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    themeLabel: string;
    parchment: string;
    emerald: string;
    formatLabel: string;
    square: string;
    story: string;
    showLatin: string;
    download: string;
    share: string;
    copy: string;
    copied: string;
    downloaded: string;
    shareFailed: string;
    close: string;
  }
> = {
  id: {
    title: 'Bagikan Kartu Ayat',
    subtitle: 'Simpan sebagai gambar rapi untuk WhatsApp, Instagram, atau kajian.',
    themeLabel: 'Tema',
    parchment: 'Perkamen',
    emerald: 'Zamrud',
    formatLabel: 'Ukuran',
    square: '1:1 Persegi',
    story: '4:5 Potret',
    showLatin: 'Sertakan transliterasi Latin',
    download: 'Unduh PNG',
    share: 'Bagikan',
    copy: 'Salin Teks',
    copied: 'Teks ayat disalin.',
    downloaded: 'Kartu ayat berhasil diunduh.',
    shareFailed: 'Perangkat tidak mendukung berbagi gambar langsung. Gunakan Unduh PNG.',
    close: 'Tutup',
  },
  en: {
    title: 'Share Ayah Card',
    subtitle: 'Export a crisp quote image for WhatsApp, Instagram, or study notes.',
    themeLabel: 'Theme',
    parchment: 'Parchment',
    emerald: 'Emerald',
    formatLabel: 'Size',
    square: '1:1 Square',
    story: '4:5 Portrait',
    showLatin: 'Include Latin transliteration',
    download: 'Download PNG',
    share: 'Share',
    copy: 'Copy Text',
    copied: 'Ayah text copied.',
    downloaded: 'Ayah card downloaded.',
    shareFailed: 'Direct image sharing is unavailable here. Use Download PNG instead.',
    close: 'Close',
  },
  ar: {
    title: 'مشاركة بطاقة الآية',
    subtitle: 'احفظ الآية كصورة أنيقة للمشاركة عبر واتساب وإنستغرام.',
    themeLabel: 'السمة',
    parchment: 'رقّ كلاسيكي',
    emerald: 'زمردي',
    formatLabel: 'المقاس',
    square: '1:1 مربع',
    story: '4:5 طولي',
    showLatin: 'إظهار النطق اللاتيني',
    download: 'تنزيل PNG',
    share: 'مشاركة',
    copy: 'نسخ النص',
    copied: 'تم نسخ نص الآية.',
    downloaded: 'تم تنزيل بطاقة الآية.',
    shareFailed: 'المشاركة المباشرة غير مدعومة. استخدم تنزيل PNG.',
    close: 'إغلاق',
  },
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawOrnamentalCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  color: string
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + dx * 28, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, y + dy * 28);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + dx * 10, y + dy * 10, 3, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export const AyahCardModal: React.FC<{
  ayah: AyahCardPayload | null;
  onClose: () => void;
}> = ({ ayah, onClose }) => {
  const { language, showToast } = useApp();
  const c = COPY[language];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [theme, setTheme] = useState<CardTheme>('parchment');
  const [format, setFormat] = useState<CardFormat>('square');
  const [includeLatin, setIncludeLatin] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!ayah || !canvasRef.current) return;

    const render = async () => {
      try {
        await document.fonts?.ready;
      } catch {
        // ignore font loading failures
      }
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = 1080;
      const h = format === 'story' ? 1350 : 1080;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isDark = theme === 'emerald';
      const bgTop = isDark ? '#0F3B27' : '#FCF9F0';
      const bgBot = isDark ? '#0A2619' : '#F3EBDA';
      const accent = isDark ? '#D9B96E' : '#A67C35';
      const primaryText = isDark ? '#F5F7F4' : '#17211C';
      const mutedText = isDark ? '#B9D0C3' : '#4E5E55';
      const badgeBg = isDark ? 'rgba(217, 185, 110, 0.16)' : '#E8F1EC';
      const badgeText = isDark ? '#E8CF92' : '#0F5132';

      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, bgTop);
      grad.addColorStop(1, bgBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle paper dot pattern
      ctx.fillStyle = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(15,81,50,0.03)';
      for (let py = 40; py < h; py += 36) {
        for (let px = 40; px < w; px += 36) {
          ctx.fillRect(px, py, 2, 2);
        }
      }

      // Outer ornamental frame
      const m = 48;
      ctx.strokeStyle = isDark ? 'rgba(217,185,110,0.45)' : 'rgba(166,124,53,0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(m, m, w - m * 2, h - m * 2);

      const m2 = 60;
      ctx.strokeStyle = isDark ? 'rgba(217,185,110,0.22)' : 'rgba(15,81,50,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(m2, m2, w - m2 * 2, h - m2 * 2);

      drawOrnamentalCorner(ctx, m + 12, m + 12, 1, 1, accent);
      drawOrnamentalCorner(ctx, w - m - 12, m + 12, -1, 1, accent);
      drawOrnamentalCorner(ctx, m + 12, h - m - 12, 1, -1, accent);
      drawOrnamentalCorner(ctx, w - m - 12, h - m - 12, -1, -1, accent);

      // Surah pill badge at top
      const badgeLabel = `QS. ${ayah.surahName} (${ayah.surahNumber}:${ayah.ayahNumber})`;
      ctx.font = '600 24px ui-sans-serif, system-ui, sans-serif';
      const badgeW = ctx.measureText(badgeLabel).width + 56;
      const badgeH = 54;
      const badgeX = (w - badgeW) / 2;
      const badgeY = format === 'story' ? 140 : 112;
      ctx.fillStyle = badgeBg;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 27);
      ctx.fill();
      ctx.fillStyle = badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, w / 2, badgeY + badgeH / 2 + 1);

      // Measure & dynamically size Arabic and translation to fit nicely
      const innerW = w - 210;
      const arLen = ayah.arabic.length;
      const arFontSize = arLen > 240 ? 40 : arLen > 140 ? 48 : arLen > 75 ? 58 : 66;
      const arLineH = arFontSize * 1.85;
      ctx.font = `${arFontSize}px "Amiri", "Scheherazade New", "Traditional Arabic", serif`;
      ctx.direction = 'rtl';
      const arLines = wrapText(ctx, ayah.arabic, innerW);
      ctx.direction = 'ltr';

      const latinText = includeLatin && ayah.latin ? ayah.latin.trim() : '';
      const latinFontSize = 24;
      ctx.font = `italic ${latinFontSize}px Georgia, ui-serif, serif`;
      const latinLines = latinText ? wrapText(ctx, latinText, innerW) : [];

      const trLen = ayah.translation.length;
      const trFontSize = trLen > 320 ? 23 : trLen > 200 ? 26 : 30;
      const trLineH = trFontSize * 1.55;
      ctx.font = `400 ${trFontSize}px ui-sans-serif, system-ui, sans-serif`;
      const trLines = wrapText(ctx, `“${ayah.translation}”`, innerW);

      const contentH =
        arLines.length * arLineH +
        (latinLines.length ? 34 + latinLines.length * 36 : 0) +
        48 + // divider gap
        trLines.length * trLineH;

      const bodyTop = badgeY + badgeH + 40;
      const bodyBottom = h - (format === 'story' ? 160 : 130);
      let cursorY = Math.max(bodyTop, bodyTop + (bodyBottom - bodyTop - contentH) / 2);

      // Draw Arabic text
      ctx.fillStyle = primaryText;
      ctx.font = `${arFontSize}px "Amiri", "Scheherazade New", "Traditional Arabic", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.direction = 'rtl';
      for (const line of arLines) {
        ctx.fillText(line, w / 2, cursorY);
        cursorY += arLineH;
      }
      ctx.direction = 'ltr';

      // Thin ornamental divider
      cursorY += 12;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 70, cursorY);
      ctx.lineTo(w / 2 + 70, cursorY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, cursorY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      cursorY += 34;

      // Optional Latin transliteration
      if (latinLines.length > 0) {
        ctx.fillStyle = badgeText;
        ctx.font = `italic 400 ${latinFontSize}px Georgia, ui-serif, serif`;
        for (const line of latinLines) {
          ctx.fillText(line, w / 2, cursorY);
          cursorY += 36;
        }
        cursorY += 18;
      }

      // Draw translation
      ctx.fillStyle = mutedText;
      ctx.font = `400 ${trFontSize}px ui-sans-serif, system-ui, sans-serif`;
      for (const line of trLines) {
        ctx.fillText(line, w / 2, cursorY);
        cursorY += trLineH;
      }

      // Footer watermark
      const footY = h - (format === 'story' ? 105 : 88);
      ctx.fillStyle = badgeText;
      ctx.font = '700 26px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('iqra+', w / 2, footY);
    };

    render();
  }, [ayah, theme, format, includeLatin]);

  if (!ayah) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `iqraplus-${ayah.surahName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${ayah.ayahNumber}.png`;
    a.click();
    showToast(c.downloaded);
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.share) {
      showToast(c.shareFailed);
      return;
    }
    canvas.toBlob(async (blob) => {
      if (!blob) {
        showToast(c.shareFailed);
        return;
      }
      const file = new File([blob], `iqraplus-${ayah.surahNumber}-${ayah.ayahNumber}.png`, {
        type: 'image/png',
      });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `QS. ${ayah.surahName}:${ayah.ayahNumber}`,
            text: `${ayah.arabic}\n\n"${ayah.translation}" — QS. ${ayah.surahName}:${ayah.ayahNumber}`,
          });
        } else {
          await navigator.share({
            title: `QS. ${ayah.surahName}:${ayah.ayahNumber}`,
            text: `${ayah.arabic}\n\n"${ayah.translation}" — QS. ${ayah.surahName}:${ayah.ayahNumber}`,
          });
        }
      } catch {
        // user cancelled share
      }
    }, 'image/png');
  };

  const handleCopy = async () => {
    const text = [
      ayah.arabic,
      includeLatin && ayah.latin ? ayah.latin : '',
      `"${ayah.translation}"`,
      `— QS. ${ayah.surahName} (${ayah.surahNumber}:${ayah.ayahNumber})`,
    ]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast(c.copied);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-5 py-4 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.title}</h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">{c.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={c.close}
            className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="rounded-2xl bg-[#EEF1EC] dark:bg-[#0D1210] p-3 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              className={`rounded-xl shadow-md max-w-full ${format === 'story' ? 'max-h-[340px]' : 'max-h-[300px]'} w-auto h-auto`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[#5E6E66] dark:text-[#8FA097]">{c.themeLabel}:</span>
              {(['parchment', 'emerald'] as CardTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    theme === t
                      ? 'bg-[#0F5132] text-white'
                      : 'border border-[#CFD8D1] dark:border-[#2C3A33] text-[#314038] dark:text-[#C4D3CB]'
                  }`}
                >
                  {t === 'parchment' ? c.parchment : c.emerald}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#5E6E66] dark:text-[#8FA097]">{c.formatLabel}:</span>
              {(['square', 'story'] as CardFormat[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    format === f
                      ? 'bg-[#0F5132] text-white'
                      : 'border border-[#CFD8D1] dark:border-[#2C3A33] text-[#314038] dark:text-[#C4D3CB]'
                  }`}
                >
                  {f === 'square' ? c.square : c.story}
                </button>
              ))}
            </div>
          </div>

          {ayah.latin && (
            <label className="inline-flex items-center gap-2 text-xs text-[#4F5E56] dark:text-[#9FB0A7] cursor-pointer">
              <input
                type="checkbox"
                checked={includeLatin}
                onChange={(e) => setIncludeLatin(e.target.checked)}
                className="accent-[#0F5132]"
              />
              <span>{c.showLatin}</span>
            </label>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#E3E9E4] dark:border-[#212C27] flex flex-wrap gap-2">
          <button
            onClick={handleDownload}
            className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26] transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{c.download}</span>
          </button>
          <button
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#0F5132]/40 text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#E8F1EC] dark:hover:bg-[#173024] transition-colors"
          >
            <Share2 className="w-4 h-4" />
            <span>{c.share}</span>
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-[#314038] dark:text-[#C4D3CB] text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{c.copy}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
