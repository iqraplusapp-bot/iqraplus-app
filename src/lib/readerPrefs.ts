import { useCallback, useEffect, useState } from 'react';
import type { AppLanguage } from './i18n';

export type QariId = 'Alafasy' | 'Husary' | 'Minshawi' | 'Sudais';
export type ArabicFontSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ReaderPrefs {
  arabicSize: ArabicFontSize;
  showTranslation: boolean;
  showLatin: boolean;
  qari: QariId;
  autoPlayNext: boolean;
}

export const READER_PREFS_KEY = 'iqraplus_reader_prefs_v1';
const PREFS_EVENT = 'iqraplus:reader-prefs-changed';

export const DEFAULT_READER_PREFS: ReaderPrefs = {
  arabicSize: 'md',
  showTranslation: true,
  showLatin: true,
  qari: 'Alafasy',
  autoPlayNext: true,
};

export interface QariOption {
  id: QariId;
  name: string;
  shortName: string;
  islamicNetworkEdition: string;
  bitrate: 128 | 192;
  everyAyahFolder: string;
  style: Record<AppLanguage, string>;
}

export const QARI_OPTIONS: QariOption[] = [
  {
    id: 'Alafasy',
    name: 'Mishary Rashid Alafasy',
    shortName: 'Alafasy',
    islamicNetworkEdition: 'ar.alafasy',
    bitrate: 128,
    everyAyahFolder: 'Alafasy_128kbps',
    style: { id: 'Merdu & Seimbang', en: 'Melodic & Balanced', ar: 'عذب ومتوازن' },
  },
  {
    id: 'Husary',
    name: 'Mahmoud Khalil Al-Husary',
    shortName: 'Al-Husary',
    islamicNetworkEdition: 'ar.husary',
    bitrate: 128,
    everyAyahFolder: 'Husary_128kbps',
    style: { id: 'Tartil & Tajwid', en: 'Clear Tajwid Pace', ar: 'مرتل ومتقن' },
  },
  {
    id: 'Minshawi',
    name: 'Muhammad Siddiq Al-Minshawi',
    shortName: 'Al-Minshawi',
    islamicNetworkEdition: 'ar.minshawi',
    bitrate: 128,
    everyAyahFolder: 'Minshawy_Murattal_128kbps',
    style: { id: 'Murattal Khusyuk', en: 'Reflective Murattal', ar: 'مرتل خاشع' },
  },
  {
    id: 'Sudais',
    name: 'Abdurrahman As-Sudais',
    shortName: 'As-Sudais',
    islamicNetworkEdition: 'ar.abdurrahmaansudais',
    bitrate: 192,
    everyAyahFolder: 'Abdurrahmaan_As-Sudais_192kbps',
    style: { id: 'Imam Masjidil Haram', en: 'Grand Mosque Imam', ar: 'إمام المسجد الحرام' },
  },
];

export const ARABIC_SIZE_MAP: Record<
  ArabicFontSize,
  { cls: string; readerCls: string; id: string; en: string; ar: string }
> = {
  sm: { cls: 'text-xl', readerCls: 'text-2xl sm:text-[1.7rem]', id: 'Kecil', en: 'Small', ar: 'صغير' },
  md: { cls: 'text-2xl', readerCls: 'text-3xl sm:text-[2.1rem]', id: 'Normal', en: 'Medium', ar: 'متوسط' },
  lg: { cls: 'text-3xl', readerCls: 'text-[2rem] sm:text-[2.5rem]', id: 'Besar', en: 'Large', ar: 'كبير' },
  xl: { cls: 'text-4xl', readerCls: 'text-[2.35rem] sm:text-[2.9rem]', id: 'Ekstra', en: 'XL', ar: 'كبير جداً' },
};

function sanitizeQari(raw: unknown): QariId {
  if (raw === 'Alafasy' || raw === 'Husary' || raw === 'Minshawi' || raw === 'Sudais') return raw;
  return DEFAULT_READER_PREFS.qari;
}

function sanitizeSize(raw: unknown): ArabicFontSize {
  if (raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') return raw;
  return DEFAULT_READER_PREFS.arabicSize;
}

export function loadReaderPrefs(): ReaderPrefs {
  if (typeof window === 'undefined') return DEFAULT_READER_PREFS;
  try {
    const raw = window.localStorage.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    return {
      arabicSize: sanitizeSize(parsed.arabicSize),
      showTranslation: typeof parsed.showTranslation === 'boolean' ? parsed.showTranslation : true,
      showLatin: typeof parsed.showLatin === 'boolean' ? parsed.showLatin : true,
      qari: sanitizeQari(parsed.qari),
      autoPlayNext: typeof parsed.autoPlayNext === 'boolean' ? parsed.autoPlayNext : true,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function saveReaderPrefs(next: ReaderPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READER_PREFS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent<ReaderPrefs>(PREFS_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }
}

export function getQariOption(id?: QariId | string): QariOption {
  return QARI_OPTIONS.find((q) => q.id === id) ?? QARI_OPTIONS[0];
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadReaderPrefs());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const custom = e as CustomEvent<ReaderPrefs>;
      if (custom.detail) {
        setPrefs(custom.detail);
      } else {
        setPrefs(loadReaderPrefs());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === READER_PREFS_KEY) setPrefs(loadReaderPrefs());
    };
    window.addEventListener(PREFS_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PREFS_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updatePref = useCallback(<K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveReaderPrefs(next);
      return next;
    });
  }, []);

  return { prefs, updatePref };
}
