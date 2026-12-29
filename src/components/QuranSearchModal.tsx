import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Folder,
  FolderPlus,
  Headphones,
  Loader2,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useApp, type BookmarkData } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { OFFLINE_SURAHS } from '../data/quranOffline';
import { fetchSurahAyahs } from '../lib/quranApi';
import type { AppLanguage } from '../lib/i18n';
import { AyahCardModal, type AyahCardPayload } from './AyahCardModal';

const PRESET_FOLDERS: Record<AppLanguage, string[]> = {
  id: ['Favorit', 'Hafalan', 'Tadabbur', 'Doa'],
  en: ['Favorites', 'Memorize', 'Reflect', 'Duas'],
  ar: ['المفضلة', 'الحفظ', 'التدبر', 'الأدعية'],
};

interface SearchVerseMatch {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  text: string;
  source: 'local' | 'api';
}

const COPY: Record<
  AppLanguage,
  {
    title: string;
    tabSearch: string;
    tabBookmarks: string;
    placeholder: string;
    surahMatches: string;
    verseMatches: string;
    searchingVerses: string;
    directJump: (s: string, a: number) => string;
    emptySearch: string;
    openTadarus: string;
    openTafhim: string;
    allFolders: string;
    noFolder: string;
    noBookmarks: string;
    folderLabel: string;
    folderPh: string;
    noteLabel: string;
    notePh: string;
    save: string;
    cancel: string;
    edit: string;
    share: string;
    delete: string;
    cloudHint: string;
    localHint: string;
    close: string;
  }
> = {
  id: {
    title: 'Cari Al-Qur\'an & Penanda',
    tabSearch: 'Cari Ayat & Surah',
    tabBookmarks: 'Folder Penanda',
    placeholder: 'Cari surah, kata, atau ketik 2:255…',
    surahMatches: 'Surah Cocok',
    verseMatches: 'Hasil Pencarian Ayat',
    searchingVerses: 'Mencari di seluruh Al-Qur\'an…',
    directJump: (s, a) => `Lompat langsung ke QS. ${s}:${a}`,
    emptySearch: 'Tidak ditemukan hasil. Coba nama surah, angka (mis. 36:1), atau kata kunci lain.',
    openTadarus: 'Tadarus',
    openTafhim: 'Tafhim',
    allFolders: 'Semua',
    noFolder: 'Umum',
    noBookmarks: 'Belum ada penanda ayat di folder ini. Tandai ayat dari Tadarus atau Tafhim.',
    folderLabel: 'Folder',
    folderPh: 'Nama folder (mis. Favorit, Doa)',
    noteLabel: 'Catatan pribadi',
    notePh: 'Tulis catatan singkat atau hikmah ayat…',
    save: 'Simpan',
    cancel: 'Batal',
    edit: 'Atur',
    share: 'Kartu',
    delete: 'Hapus',
    cloudHint: 'Tersinkron ke cloud Firestore & cache perangkat.',
    localHint: 'Tersimpan lokal di perangkat. Masuk & verifikasi email untuk sinkronisasi cloud.',
    close: 'Tutup',
  },
  en: {
    title: 'Quran Search & Bookmarks',
    tabSearch: 'Search Quran',
    tabBookmarks: 'Bookmark Folders',
    placeholder: 'Search surah, word, or type 2:255…',
    surahMatches: 'Matching Surahs',
    verseMatches: 'Matching Ayahs',
    searchingVerses: 'Searching across the Quran…',
    directJump: (s, a) => `Jump directly to QS. ${s}:${a}`,
    emptySearch: 'No matches found. Try a surah name, reference (e.g. 36:1), or another keyword.',
    openTadarus: 'Tadarus',
    openTafhim: 'Tafhim',
    allFolders: 'All',
    noFolder: 'General',
    noBookmarks: 'No bookmarked ayahs in this folder yet. Bookmark an ayah from Tadarus or Tafhim.',
    folderLabel: 'Folder',
    folderPh: 'Folder name (e.g. Favorites, Duas)',
    noteLabel: 'Personal note',
    notePh: 'Write a brief reflection or reminder…',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Organize',
    share: 'Card',
    delete: 'Delete',
    cloudHint: 'Synced to Firestore cloud & local cache.',
    localHint: 'Saved locally on this device. Sign in and verify email for cloud sync.',
    close: 'Close',
  },
  ar: {
    title: 'البحث في القرآن والعلامات',
    tabSearch: 'بحث السور والآيات',
    tabBookmarks: 'مجلدات العلامات',
    placeholder: 'ابحث عن سورة أو كلمة أو اكتب 2:255…',
    surahMatches: 'السور المطابقة',
    verseMatches: 'الآيات المطابقة',
    searchingVerses: 'جاري البحث في القرآن الكريم…',
    directJump: (s, a) => `انتقال مباشر إلى ${s}:${a}`,
    emptySearch: 'لا توجد نتائج. جرّب اسم سورة أو مرجعاً مثل 36:1 أو كلمة أخرى.',
    openTadarus: 'التدارس',
    openTafhim: 'التفهيم',
    allFolders: 'الكل',
    noFolder: 'عام',
    noBookmarks: 'لا توجد علامات في هذا المجلد بعد. أضف علامة من التدارس أو التفهيم.',
    folderLabel: 'المجلد',
    folderPh: 'اسم المجلد (مثل المفضلة، الأدعية)',
    noteLabel: 'ملاحظة شخصية',
    notePh: 'اكتب فائدة أو تأملاً مختصراً…',
    save: 'حفظ',
    cancel: 'إلغاء',
    edit: 'تنظيم',
    share: 'بطاقة',
    delete: 'حذف',
    cloudHint: 'متزامن مع السحابة والذاكرة المحلية.',
    localHint: 'محفوظ محلياً على هذا الجهاز. سجّل الدخول للمزامنة السحابية.',
    close: 'إغلاق',
  },
};

export const QuranSearchModal: React.FC<{
  open: boolean;
  initialTab?: 'search' | 'bookmarks';
  onClose: () => void;
}> = ({ open, initialTab = 'search', onClose }) => {
  const {
    language,
    user,
    bookmarks,
    updateBookmarkMeta,
    deleteBookmark,
    setActiveSurah,
    setView,
    saveLastRead,
  } = useApp();
  const c = COPY[language];

  const [tab, setTab] = useState<'search' | 'bookmarks'>(initialTab);
  const [queryText, setQueryText] = useState('');
  const [verseMatches, setVerseMatches] = useState<SearchVerseMatch[]>([]);
  const [searching, setSearching] = useState(false);

  const [folderFilter, setFolderFilter] = useState<string>('__all__');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFolder, setEditFolder] = useState('');
  const [editNote, setEditNote] = useState('');
  const [cardAyah, setCardAyah] = useState<AyahCardPayload | null>(null);
  const [loadingCardId, setLoadingCardId] = useState<string | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // Direct "surah:ayah" parser (e.g., 2:255 or 36 1)
  const directRef = useMemo(() => {
    const m = queryText.trim().match(/^(\d{1,3})\s*[:./\s]\s*(\d{1,3})$/);
    if (!m) return null;
    const s = Number(m[1]);
    const a = Number(m[2]);
    const meta = SURAHS.find((x) => x.number === s);
    if (!meta || a < 1 || a > meta.ayahCount) return null;
    return { surahNumber: s, surahName: meta.name, ayahNumber: a };
  }, [queryText]);

  const surahMatches = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return SURAHS.slice(0, 8);
    return SURAHS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.meaningId.toLowerCase().includes(q) ||
        s.arabicName.includes(queryText.trim()) ||
        String(s.number) === q
    ).slice(0, 12);
  }, [queryText]);

  // Full-text verse search (AlQuran Cloud API + offline bundled fallback)
  useEffect(() => {
    if (!open || tab !== 'search') return;
    const q = queryText.trim();
    if (q.length < 3 || directRef || /^\d+$/.test(q)) {
      setVerseMatches([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      // 1. Instant local search in bundled OFFLINE_SURAHS
      const qLower = q.toLowerCase();
      const localHits: SearchVerseMatch[] = [];
      for (const [sKey, ayahs] of Object.entries(OFFLINE_SURAHS)) {
        const sNum = Number(sKey);
        const sMeta = SURAHS.find((x) => x.number === sNum);
        for (const a of ayahs) {
          if (
            a.translation.toLowerCase().includes(qLower) ||
            a.latin.toLowerCase().includes(qLower) ||
            a.arabic.includes(q)
          ) {
            localHits.push({
              surahNumber: sNum,
              surahName: sMeta?.name ?? `Surah ${sNum}`,
              ayahNumber: a.number,
              text: a.translation,
              source: 'local',
            });
            if (localHits.length >= 12) break;
          }
        }
        if (localHits.length >= 12) break;
      }

      if (!cancelled && localHits.length > 0) {
        setVerseMatches(localHits);
      }

      // 2. Live search via AlQuran Cloud public API
      try {
        const hasArabic = /[\u0600-\u06FF]/.test(q);
        const edition = hasArabic
          ? 'quran-simple-clean'
          : language === 'id'
            ? 'id.indonesian'
            : 'en.sahih';
        const res = await fetch(
          `https://api.alquran.cloud/v1/search/${encodeURIComponent(q)}/all/${edition}`
        );
        if (res.ok && !cancelled) {
          const json = await res.json();
          const raw = json?.data?.matches;
          if (Array.isArray(raw) && raw.length > 0) {
            const apiHits: SearchVerseMatch[] = raw.slice(0, 20).map(
              (item: {
                numberInSurah: number;
                text: string;
                surah: { number: number; englishName?: string };
              }) => {
                const meta = SURAHS.find((s) => s.number === item.surah?.number);
                return {
                  surahNumber: item.surah?.number ?? 1,
                  surahName: meta?.name ?? item.surah?.englishName ?? `Surah ${item.surah?.number}`,
                  ayahNumber: item.numberInSurah ?? 1,
                  text: String(item.text ?? ''),
                  source: 'api',
                };
              }
            );
            setVerseMatches(apiHits);
          } else if (localHits.length === 0) {
            setVerseMatches([]);
          }
        }
      } catch {
        if (!cancelled) setVerseMatches(localHits);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, tab, queryText, directRef, language]);

  const folderOptions = useMemo(() => {
    const custom = new Set<string>();
    for (const b of bookmarks) {
      if (b.folder?.trim()) custom.add(b.folder.trim());
    }
    return Array.from(custom).sort((a, b) => a.localeCompare(b));
  }, [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    if (folderFilter === '__all__') return bookmarks;
    if (folderFilter === '__none__') return bookmarks.filter((b) => !b.folder?.trim());
    return bookmarks.filter((b) => (b.folder?.trim() || '') === folderFilter);
  }, [bookmarks, folderFilter]);

  const jumpTo = async (surahNumber: number, ayahNumber: number, target: 'tadarus' | 'tafhim') => {
    setActiveSurah(surahNumber);
    await saveLastRead(surahNumber, ayahNumber);
    setView(target);
    onClose();
  };

  const openShareCardForBookmark = async (bm: BookmarkData) => {
    setLoadingCardId(bm.id);
    try {
      const res = await fetchSurahAyahs(bm.surahNumber);
      const found = res.ayahs.find((a) => a.number === bm.ayahNumber) ?? res.ayahs[0];
      const meta = SURAHS.find((s) => s.number === bm.surahNumber);
      if (found) {
        setCardAyah({
          surahNumber: bm.surahNumber,
          surahName: bm.surahName || meta?.name || `Surah ${bm.surahNumber}`,
          surahArabicName: meta?.arabicName,
          ayahNumber: bm.ayahNumber,
          arabic: found.arabic,
          latin: found.latin,
          translation: found.translation,
        });
      }
    } finally {
      setLoadingCardId(null);
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl mt-4 sm:mt-10 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.title}</h2>
            <div className="flex items-center gap-2">
              <div className="inline-flex p-0.5 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] text-xs font-semibold">
                <button
                  onClick={() => setTab('search')}
                  className={`px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                    tab === 'search'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{c.tabSearch}</span>
                </button>
                <button
                  onClick={() => setTab('bookmarks')}
                  className={`px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                    tab === 'bookmarks'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{c.tabBookmarks}</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-75">({bookmarks.length})</span>
                </button>
              </div>
              <button
                onClick={onClose}
                aria-label={c.close}
                className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {tab === 'search' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Search Box */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#5E6E66] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  autoFocus
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder={c.placeholder}
                  className="w-full rounded-2xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-10 pe-10 py-3 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
                />
                {queryText && (
                  <button
                    onClick={() => setQueryText('')}
                    aria-label="Clear"
                    className="p-1 rounded-lg text-[#5E6E66] absolute end-2.5 top-1/2 -translate-y-1/2 hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Direct Reference Jump */}
              {directRef && (
                <div className="rounded-2xl border border-[#0F5132]/40 bg-[#E8F1EC] dark:bg-[#173024] p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#0F5132] dark:text-[#8AD1A8]">
                    {c.directJump(directRef.surahName, directRef.ayahNumber)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => jumpTo(directRef.surahNumber, directRef.ayahNumber, 'tadarus')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>{c.openTadarus}</span>
                    </button>
                    <button
                      onClick={() => jumpTo(directRef.surahNumber, directRef.ayahNumber, 'tafhim')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] text-xs font-semibold"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{c.openTafhim}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Surah Matches */}
              {surahMatches.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5E6E66] dark:text-[#8FA097]">
                    {c.surahMatches}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {surahMatches.map((s) => (
                      <div
                        key={s.number}
                        className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-[#FAFBF9] dark:bg-[#0F1512] p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                            {s.number}. {s.name}{' '}
                            <span className="font-arabic text-sm text-[#0F5132] dark:text-[#7BC49A] ms-1">
                              {s.arabicName}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">
                            {s.meaningId} · {s.ayahCount}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => jumpTo(s.number, 1, 'tadarus')}
                            className="px-2 py-1 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-[10px] font-semibold"
                          >
                            {c.openTadarus}
                          </button>
                          <button
                            onClick={() => jumpTo(s.number, 1, 'tafhim')}
                            className="px-2 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] font-semibold"
                          >
                            {c.openTafhim}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verse Full-Text Matches */}
              {(searching || verseMatches.length > 0) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5E6E66] dark:text-[#8FA097]">
                      {c.verseMatches}
                    </p>
                    {searching && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#0F5132] dark:text-[#7BC49A]">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{c.searchingVerses}</span>
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {verseMatches.map((m, i) => (
                      <div
                        key={`${m.surahNumber}-${m.ayahNumber}-${i}`}
                        className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                            QS. {m.surahName} ({m.surahNumber}:{m.ayahNumber})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => jumpTo(m.surahNumber, m.ayahNumber, 'tadarus')}
                              className="px-2.5 py-1 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-[10px] font-semibold"
                            >
                              {c.openTadarus}
                            </button>
                            <button
                              onClick={() => jumpTo(m.surahNumber, m.ayahNumber, 'tafhim')}
                              className="px-2.5 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] font-semibold"
                            >
                              {c.openTafhim}
                            </button>
                          </div>
                        </div>
                        <p
                          dir={/[\u0600-\u06FF]/.test(m.text) ? 'rtl' : undefined}
                          className="text-xs text-[#314038] dark:text-[#C4D3CB] leading-relaxed line-clamp-3"
                        >
                          {m.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!searching && surahMatches.length === 0 && verseMatches.length === 0 && !directRef && (
                <p className="text-center text-xs text-[#5E6E66] dark:text-[#8FA097] py-6">{c.emptySearch}</p>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Folder Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setFolderFilter('__all__')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    folderFilter === '__all__'
                      ? 'bg-[#0F5132] text-white'
                      : 'border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7]'
                  }`}
                >
                  {c.allFolders} ({bookmarks.length})
                </button>
                <button
                  onClick={() => setFolderFilter('__none__')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    folderFilter === '__none__'
                      ? 'bg-[#0F5132] text-white'
                      : 'border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7]'
                  }`}
                >
                  {c.noFolder}
                </button>
                {folderOptions.map((f) => (
                  <button
                    key={f}
                    onClick={() => setFolderFilter(f)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      folderFilter === f
                        ? 'bg-[#0F5132] text-white'
                        : 'border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7]'
                    }`}
                  >
                    <Folder className="w-3 h-3" />
                    <span>{f}</span>
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                {user?.emailVerified ? c.cloudHint : c.localHint}
              </p>

              {filteredBookmarks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CFD8D1] dark:border-[#2C3A33] p-8 text-center text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {c.noBookmarks}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredBookmarks.map((bm) => {
                    const isEditing = editingId === bm.id;
                    return (
                      <div
                        key={bm.id}
                        className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                              QS. {bm.surahName} ({bm.surahNumber}:{bm.ayahNumber})
                            </p>
                            {bm.folder && (
                              <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]">
                                <Folder className="w-2.5 h-2.5" />
                                <span>{bm.folder}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              onClick={() => jumpTo(bm.surahNumber, bm.ayahNumber, 'tadarus')}
                              className="px-2.5 py-1 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-[10px] font-semibold"
                            >
                              {c.openTadarus}
                            </button>
                            <button
                              onClick={() => jumpTo(bm.surahNumber, bm.ayahNumber, 'tafhim')}
                              className="px-2.5 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] font-semibold"
                            >
                              {c.openTafhim}
                            </button>
                            <button
                              onClick={() => openShareCardForBookmark(bm)}
                              disabled={loadingCardId === bm.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] font-semibold"
                            >
                              {loadingCardId === bm.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Share2 className="w-3 h-3" />
                              )}
                              <span>{c.share}</span>
                            </button>
                            <button
                              onClick={() => {
                                setEditingId(bm.id);
                                setEditFolder(bm.folder ?? '');
                                setEditNote(bm.note ?? '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] font-semibold"
                            >
                              <FolderPlus className="w-3 h-3" />
                              <span>{c.edit}</span>
                            </button>
                            <button
                              onClick={() => deleteBookmark(bm.id)}
                              aria-label={c.delete}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {bm.note && !isEditing && (
                          <p className="text-xs text-[#4F5E56] dark:text-[#A9B9B0] bg-white dark:bg-[#131A17] rounded-xl px-3 py-2 border border-[#E3E9E4] dark:border-[#212C27]">
                            {bm.note}
                          </p>
                        )}

                        {isEditing && (
                          <div className="space-y-2.5 pt-2 border-t border-[#E3E9E4] dark:border-[#212C27]">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-semibold text-[#4F5E56] dark:text-[#9FB0A7]">
                                {c.folderLabel}
                              </label>
                              <input
                                type="text"
                                maxLength={60}
                                value={editFolder}
                                onChange={(e) => setEditFolder(e.target.value)}
                                placeholder={c.folderPh}
                                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-3 py-2 text-xs"
                              />
                              <div className="flex flex-wrap gap-1 pt-1">
                                {PRESET_FOLDERS[language].map((pf) => (
                                  <button
                                    key={pf}
                                    type="button"
                                    onClick={() => setEditFolder(pf)}
                                    className="px-2 py-0.5 rounded-md border border-[#CFD8D1] dark:border-[#2C3A33] text-[10px] hover:border-[#0F5132]"
                                  >
                                    {pf}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[11px] font-semibold text-[#4F5E56] dark:text-[#9FB0A7]">
                                {c.noteLabel}
                              </label>
                              <textarea
                                rows={2}
                                maxLength={500}
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                placeholder={c.notePh}
                                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-3 py-2 text-xs resize-none"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-3 py-1.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold"
                              >
                                {c.cancel}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateBookmarkMeta(bm.id, {
                                    folder: editFolder,
                                    note: editNote,
                                  });
                                  setEditingId(null);
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold"
                              >
                                {c.save}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AyahCardModal ayah={cardAyah} onClose={() => setCardAyah(null)} />
    </>
  );
};
