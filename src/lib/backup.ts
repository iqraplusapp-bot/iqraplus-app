/**
 * Personal JSON backup export and safe validated restore helper for iqra+.
 */
import type { BookmarkData, JournalEntryData, QadhaLogData, TahfidzItemData } from '../contexts/AppContext';
import type { ReaderPrefs } from './readerPrefs';

export interface IqraBackupPayload {
  app: 'iqra+';
  version: 1;
  exportedAt: string;
  bookmarks: BookmarkData[];
  journals: JournalEntryData[];
  tahfidzItems: TahfidzItemData[];
  qadhaLogs: Record<string, QadhaLogData>;
  umrohChecked: string[];
  readerPrefs?: ReaderPrefs;
  dailyPageTarget?: number;
  reminderEnabled?: boolean;
  reminderTime?: string;
  prayerAlertsEnabled?: boolean;
}

export function triggerBackupDownload(payload: IqraBackupPayload): string {
  const dateKey = new Date().toISOString().slice(0, 10);
  const filename = `iqraplus-backup-${dateKey}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function validateBackupJson(rawText: string): {
  ok: true;
  data: IqraBackupPayload;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'INVALID_JSON' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'INVALID_SHAPE' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'iqra+' || obj.version !== 1) {
    return { ok: false, error: 'UNSUPPORTED_VERSION' };
  }

  const bookmarks: BookmarkData[] = Array.isArray(obj.bookmarks)
    ? obj.bookmarks
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .filter(
          (b) =>
            typeof b.surahNumber === 'number' &&
            b.surahNumber >= 1 &&
            b.surahNumber <= 114 &&
            typeof b.ayahNumber === 'number' &&
            b.ayahNumber >= 1 &&
            b.ayahNumber <= 286 &&
            typeof b.surahName === 'string'
        )
        .slice(0, 200)
        .map((b) => ({
          id: `bm_${b.surahNumber}_${b.ayahNumber}`,
          surahNumber: Math.round(Number(b.surahNumber)),
          surahName: String(b.surahName).slice(0, 80),
          ayahNumber: Math.round(Number(b.ayahNumber)),
          label: typeof b.label === 'string' ? b.label.slice(0, 120) : `${String(b.surahName).slice(0, 80)} : ${b.ayahNumber}`,
          ...(typeof b.folder === 'string' && b.folder.trim() ? { folder: b.folder.trim().slice(0, 60) } : {}),
          ...(typeof b.note === 'string' && b.note.trim() ? { note: b.note.trim().slice(0, 500) } : {}),
        }))
    : [];

  const journals: JournalEntryData[] = Array.isArray(obj.journals)
    ? obj.journals
        .filter((j): j is Record<string, unknown> => Boolean(j && typeof j === 'object'))
        .filter(
          (j) =>
            typeof j.surahNumber === 'number' &&
            typeof j.ayahNumber === 'number' &&
            typeof j.title === 'string' &&
            typeof j.reflection === 'string'
        )
        .slice(0, 200)
        .map((j, i) => {
          const moodRaw = String(j.mood ?? 'syukur');
          const mood = (['syukur', 'tenang', 'muhasabah', 'harapan', 'sabar'].includes(moodRaw)
            ? moodRaw
            : 'syukur') as JournalEntryData['mood'];
          return {
            id: typeof j.id === 'string' ? j.id.slice(0, 64) : `jn_imp_${Date.now()}_${i}`,
            surahNumber: Math.min(114, Math.max(1, Math.round(Number(j.surahNumber)))),
            surahName: typeof j.surahName === 'string' ? j.surahName.slice(0, 80) : `Surah ${j.surahNumber}`,
            ayahNumber: Math.min(286, Math.max(1, Math.round(Number(j.ayahNumber)))),
            title: String(j.title).slice(0, 140),
            mood,
            reflection: String(j.reflection).slice(0, 2000),
            ...(typeof j.actionStep === 'string' && j.actionStep.trim() ? { actionStep: j.actionStep.trim().slice(0, 500) } : {}),
          };
        })
    : [];

  const tahfidzItems: TahfidzItemData[] = Array.isArray(obj.tahfidzItems)
    ? obj.tahfidzItems
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .filter(
          (t) =>
            typeof t.surahNumber === 'number' &&
            t.surahNumber >= 1 &&
            t.surahNumber <= 114 &&
            typeof t.ayahNumber === 'number' &&
            t.ayahNumber >= 1 &&
            t.ayahNumber <= 286
        )
        .slice(0, 200)
        .map((t) => ({
          id: `tf_${t.surahNumber}_${t.ayahNumber}`,
          surahNumber: Math.round(Number(t.surahNumber)),
          surahName: typeof t.surahName === 'string' ? t.surahName.slice(0, 80) : `Surah ${t.surahNumber}`,
          ayahNumber: Math.round(Number(t.ayahNumber)),
          stage: (['baru', 'proses', 'kuat', 'mutqin'].includes(String(t.stage)) ? t.stage : 'baru') as TahfidzItemData['stage'],
          easeFactor: typeof t.easeFactor === 'number' ? Math.min(4, Math.max(1.3, t.easeFactor)) : 2.5,
          intervalDays: typeof t.intervalDays === 'number' ? Math.min(3650, Math.max(0, Math.round(t.intervalDays))) : 1,
          reviewCount: typeof t.reviewCount === 'number' ? Math.min(10000, Math.max(0, Math.round(t.reviewCount))) : 0,
          nextReviewDate:
            typeof t.nextReviewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.nextReviewDate)
              ? t.nextReviewDate
              : new Date().toISOString().slice(0, 10),
        }))
    : [];

  const qadhaLogs: Record<string, QadhaLogData> = {};
  if (obj.qadhaLogs && typeof obj.qadhaLogs === 'object') {
    for (const [k, v] of Object.entries(obj.qadhaLogs as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
      const entry = v as Record<string, unknown>;
      qadhaLogs[k] = {
        dateKey: k,
        status: entry.status === 'completed' ? 'completed' : 'scheduled',
        ...(typeof entry.note === 'string' && entry.note.trim() ? { note: entry.note.trim().slice(0, 200) } : {}),
      };
    }
  }

  const umrohChecked = Array.isArray(obj.umrohChecked)
    ? obj.umrohChecked.filter((x): x is string => typeof x === 'string').slice(0, 40)
    : [];

  return {
    ok: true,
    data: {
      app: 'iqra+',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      bookmarks,
      journals,
      tahfidzItems,
      qadhaLogs,
      umrohChecked,
      readerPrefs: obj.readerPrefs && typeof obj.readerPrefs === 'object' ? (obj.readerPrefs as ReaderPrefs) : undefined,
      dailyPageTarget:
        typeof obj.dailyPageTarget === 'number' && obj.dailyPageTarget >= 0.5 && obj.dailyPageTarget <= 20
          ? obj.dailyPageTarget
          : undefined,
      reminderEnabled: typeof obj.reminderEnabled === 'boolean' ? obj.reminderEnabled : undefined,
      reminderTime:
        typeof obj.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(obj.reminderTime)
          ? obj.reminderTime
          : undefined,
      prayerAlertsEnabled: typeof obj.prayerAlertsEnabled === 'boolean' ? obj.prayerAlertsEnabled : undefined,
    },
  };
}
