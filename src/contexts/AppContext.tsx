import React, { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  orderBy,
  getDoc,
  getDocs,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { CITIES, fetchPrayerTimes, type CityPreset, type PrayerSchedule } from '../lib/prayerTimes';
import { fetchEntitlement, type ProAccessSource, type ServerEntitlement } from '../lib/entitlement';
import type { AppLanguage } from '../lib/i18n';

export type AppView =
  | 'home'
  | 'talim'
  | 'tadarus'
  | 'tahfidz'
  | 'tafhim'
  | 'tadabbur'
  | 'ustadz'
  | 'kelas'
  | 'ibadah'
  | 'settings';

export type AccountRole = 'institusi' | 'guru' | 'santri' | 'orangtua';

export interface OrganizationItem {
  orgId: string;
  ownerId: string;
  name: string;
  type: 'pesantren' | 'madrasah' | 'sekolah' | 'komunitas';
  city?: string;
}

export interface ClassroomItem {
  classId: string;
  teacherId: string;
  teacherName: string;
  orgId?: string;
  name: string;
  description?: string;
  targetJilid: number;
  inviteToken: string;
  status: 'active' | 'archived';
}

export interface ClassMemberItem {
  memberId: string;
  classId: string;
  className: string;
  inviteToken: string;
  teacherId: string;
  userId: string;
  displayName: string;
  memberRole: 'santri' | 'orangtua';
  currentJilid: number;
  xp: number;
  streakDays: number;
}

export interface RecitationSubmissionItem {
  submissionId: string;
  classId: string;
  className: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  source: 'quranlab' | 'nabr' | 'manual';
  flagCount: number;
  durationSec: number;
  status: 'pending' | 'reviewed';
  reviewTag?: 'mumtaz' | 'jayyid' | 'ulang';
  teacherNote?: string;
  studentNote?: string;
  dateKey: string;
}

export interface WeeklyDayBucket {
  dateKey: string;
  label: string;
  pages: number;
  submissions: number;
}

export type IbadahTool =
  | 'jadwal'
  | 'kiblat'
  | 'sholat'
  | 'doa'
  | 'dzikir'
  | 'hadits'
  | 'ramadhan'
  | 'umroh'
  | 'jenazah';

export interface TalimProgressItem {
  lessonId: string;
  volume: number;
  score: number;
  completed: boolean;
  attempts: number;
}

export interface TadarusLogItem {
  id: string;
  surahNumber: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  pagesRead: number;
  juz: number;
  note?: string;
  dateKey: string;
}

export interface TahsinLogItem {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  overallScore: number;
  summary: string;
}

export interface KhatamPlanItem {
  id: string;
  targetDays: number;
  totalPages: number;
  completedPages: number;
  startDate: string;
  status: 'active' | 'completed';
}

export interface TahfidzItemData {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  stage: 'baru' | 'proses' | 'kuat' | 'mutqin';
  easeFactor: number;
  intervalDays: number;
  reviewCount: number;
  nextReviewDate: string;
}

export interface BookmarkData {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  label?: string;
  folder?: string;
  note?: string;
}

export interface JournalEntryData {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  title: string;
  mood: 'syukur' | 'tenang' | 'muhasabah' | 'harapan' | 'sabar';
  reflection: string;
  actionStep?: string;
  dateDisplay?: string;
}

export interface QadhaLogData {
  dateKey: string;
  status: 'scheduled' | 'completed';
  note?: string;
}

export interface LeaderboardRow {
  uid: string;
  displayName: string;
  xp: number;
  streakDays: number;
  bestQuizScore: number;
}

export interface UstadzSourceItem {
  provider: 'quran_foundation' | 'kemenag_tafsir' | 'kalimat' | 'islamic_app';
  title: string;
  citation: string;
  url?: string;
}

export interface UstadzThreadItem {
  id: string;
  topic: string;
  question: string;
  answer: string;
  references: string[];
  followUps: string[];
  note: string;
  ragStatus?: 'grounded' | 'insufficient_references';
  sources?: UstadzSourceItem[];
  createdAt: string;
}

interface AppContextValue {
  view: AppView;
  setView: (v: AppView) => void;
  ibadahTool: IbadahTool;
  setIbadahTool: (t: IbadahTool) => void;
  activeSurah: number;
  setActiveSurah: (n: number) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  city: CityPreset;
  setCity: (c: CityPreset) => void;
  prayerSchedule: PrayerSchedule | null;
  authReady: boolean;
  user: User | null;
  authModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  openAuthModal: (mode?: 'signin' | 'signup') => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; errorCode?: string; message?: string }>;
  signUpWithEmail: (
    displayName: string,
    email: string,
    password: string,
    role: AccountRole
  ) => Promise<{ ok: boolean; errorCode?: string; message?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; errorCode?: string; message?: string }>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  xp: number;
  streakDays: number;
  hearts: number;
  lastReadSurah: number;
  lastReadAyah: number;
  subscriptionTier: 'free' | 'pro';
  isPro: boolean;
  /** Server-verified admin_pro_access entitlement (admins only, never stored client-side). */
  adminProAccess: boolean;
  proAccessSource: ProAccessSource | null;
  refreshEntitlement: () => Promise<void>;
  addXp: (amount: number) => Promise<void>;
  loseHeart: () => void;
  refillHearts: () => void;
  saveLastRead: (surah: number, ayah: number) => Promise<void>;
  talimProgress: Record<string, TalimProgressItem>;
  saveTalimProgress: (item: TalimProgressItem) => Promise<void>;
  tadarusLogs: TadarusLogItem[];
  addTadarusLog: (log: Omit<TadarusLogItem, 'id'>) => Promise<void>;
  tahsinLogs: TahsinLogItem[];
  addTahsinLog: (log: Omit<TahsinLogItem, 'id'>) => Promise<void>;
  khatamPlan: KhatamPlanItem | null;
  saveKhatamPlan: (targetDays: number) => Promise<void>;
  tahfidzItems: TahfidzItemData[];
  addTahfidzItem: (surahNumber: number, surahName: string, ayahNumber: number) => Promise<void>;
  reviewTahfidzItem: (itemId: string, quality: 'ulang' | 'lumayan' | 'lancar') => Promise<void>;
  deleteTahfidzItem: (itemId: string) => Promise<void>;
  ustadzThreads: UstadzThreadItem[];
  saveUstadzThread: (thread: Omit<UstadzThreadItem, 'id' | 'createdAt'> & { createdAt?: string }) => Promise<void>;
  deleteUstadzThread: (id: string) => Promise<void>;
  bookmarks: BookmarkData[];
  toggleBookmark: (
    surahNumber: number,
    surahName: string,
    ayahNumber: number,
    opts?: { folder?: string; note?: string }
  ) => Promise<void>;
  updateBookmarkMeta: (
    id: string,
    meta: { folder?: string; note?: string; label?: string }
  ) => Promise<void>;
  deleteBookmark: (id: string) => Promise<void>;
  journals: JournalEntryData[];
  saveJournal: (entry: Omit<JournalEntryData, 'id'>, existingId?: string) => Promise<void>;
  deleteJournal: (id: string) => Promise<void>;
  qadhaLogs: Record<string, QadhaLogData>;
  saveQadhaLog: (dateKey: string, status: 'scheduled' | 'completed', note?: string) => Promise<void>;
  deleteQadhaLog: (dateKey: string) => Promise<void>;
  umrohChecked: string[];
  toggleUmrohCheck: (id: string) => Promise<void>;
  saveTasbihLog: (phrase: string, count: number, target: number) => Promise<void>;
  saveQuizScore: (narratorFilter: string, score: number, totalQuestions: number) => Promise<void>;
  leaderboard: LeaderboardRow[];
  activeRole: AccountRole;
  setActiveRole: (role: AccountRole) => void;
  placementLevel: number | null;
  applyPlacementLevel: (level: number) => Promise<void>;
  organizations: OrganizationItem[];
  createOrganization: (name: string, type: OrganizationItem['type'], cityName?: string) => Promise<void>;
  myClasses: ClassroomItem[];
  joinedClasses: ClassMemberItem[];
  teacherClassMembers: ClassMemberItem[];
  createClassroom: (name: string, targetJilid: number, description?: string, orgId?: string) => Promise<ClassroomItem>;
  regenerateClassToken: (classId: string) => Promise<void>;
  joinClassByToken: (token: string, role: 'santri' | 'orangtua') => Promise<{ ok: boolean; message: string }>;
  removeClassMember: (memberId: string) => Promise<void>;
  mySubmissions: RecitationSubmissionItem[];
  teacherSubmissions: RecitationSubmissionItem[];
  parentSubmissions: RecitationSubmissionItem[];
  submitRecitationForReview: (input: {
    classId: string;
    surahNumber: number;
    ayahNumber: number;
    surahName: string;
    source: 'quranlab' | 'nabr' | 'manual';
    flagCount: number;
    durationSec: number;
    studentNote?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  reviewRecitationSubmission: (
    submissionId: string,
    reviewTag: 'mumtaz' | 'jayyid' | 'ulang',
    teacherNote: string
  ) => Promise<void>;
  deleteRecitationSubmission: (submissionId: string) => Promise<void>;
  dailyPageTarget: number;
  setDailyPageTarget: (pages: number) => void;
  reminderEnabled: boolean;
  reminderTime: string;
  setReminderConfig: (enabled: boolean, time: string) => void;
  todayPagesRead: number;
  weeklySummary: WeeklyDayBucket[];
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LOCAL_KEY = 'iqraplus_local_state_v1';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'item';
}

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [localCache] = useState<Record<string, unknown>>(() => readLocal());

  const [view, setView] = useState<AppView>('home');
  const [ibadahTool, setIbadahTool] = useState<IbadahTool>('jadwal');
  const [activeSurah, setActiveSurah] = useState<number>(1);
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('iqraplus_theme') === 'dark');
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('iqraplus_lang');
    return saved === 'en' || saved === 'ar' ? saved : 'id';
  });
  const [city, setCityState] = useState<CityPreset>(() => {
    const saved = localStorage.getItem('iqraplus_city');
    return CITIES.find((c) => c.name === saved) ?? CITIES[0];
  });
  const cityRef = useRef<CityPreset>(city);
  useEffect(() => {
    cityRef.current = city;
  }, [city]);
  const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [, setAuthRevision] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');

  const [xp, setXp] = useState<number>(() => Number(localCache.xp ?? 40));
  const [streakDays, setStreakDays] = useState<number>(() => Number(localCache.streakDays ?? 1));
  const [hearts, setHearts] = useState<number>(() => Number(localCache.hearts ?? 5));
  const [lastReadSurah, setLastReadSurah] = useState<number>(() => Number(localCache.lastReadSurah ?? 1));
  const [lastReadAyah, setLastReadAyah] = useState<number>(() => Number(localCache.lastReadAyah ?? 1));
  const [subscriptionTier, setSubscriptionTier] = useState<'free' | 'pro'>('free');
  const [entitlement, setEntitlement] = useState<ServerEntitlement | null>(null);

  const [talimProgress, setTalimProgress] = useState<Record<string, TalimProgressItem>>(
    () => (localCache.talimProgress as Record<string, TalimProgressItem>) ?? {}
  );
  const [tadarusLogs, setTadarusLogs] = useState<TadarusLogItem[]>(
    () => (localCache.tadarusLogs as TadarusLogItem[]) ?? []
  );
  const [tahsinLogs, setTahsinLogs] = useState<TahsinLogItem[]>(
    () => (localCache.tahsinLogs as TahsinLogItem[]) ?? []
  );
  const [khatamPlan, setKhatamPlan] = useState<KhatamPlanItem | null>(
    () => (localCache.khatamPlan as KhatamPlanItem | null) ?? null
  );
  const [tahfidzItems, setTahfidzItems] = useState<TahfidzItemData[]>(
    () => (localCache.tahfidzItems as TahfidzItemData[]) ?? []
  );
  const [bookmarks, setBookmarks] = useState<BookmarkData[]>(
    () => (localCache.bookmarks as BookmarkData[]) ?? []
  );
  const [journals, setJournals] = useState<JournalEntryData[]>(
    () => (localCache.journals as JournalEntryData[]) ?? []
  );
  const [qadhaLogs, setQadhaLogs] = useState<Record<string, QadhaLogData>>(
    () => (localCache.qadhaLogs as Record<string, QadhaLogData>) ?? {}
  );
  const [umrohChecked, setUmrohChecked] = useState<string[]>(
    () => (localCache.umrohChecked as string[]) ?? []
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [activeRole, setActiveRoleState] = useState<AccountRole>(() => {
    const saved = localStorage.getItem('iqraplus_role_v1');
    return saved === 'institusi' || saved === 'guru' || saved === 'orangtua' ? saved : 'santri';
  });
  const [placementLevel, setPlacementLevelState] = useState<number | null>(() => {
    const saved = localStorage.getItem('iqraplus_placement_level_v1');
    const num = saved ? Number(saved) : NaN;
    return Number.isInteger(num) && num >= 1 && num <= 6 ? num : null;
  });
  const [organizations, setOrganizations] = useState<OrganizationItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_orgs_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [myClasses, setMyClasses] = useState<ClassroomItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_my_classes_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [joinedClasses, setJoinedClasses] = useState<ClassMemberItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_joined_classes_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [teacherClassMembers, setTeacherClassMembers] = useState<ClassMemberItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_teacher_members_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [mySubmissions, setMySubmissions] = useState<RecitationSubmissionItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_my_submissions_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [teacherSubmissions, setTeacherSubmissions] = useState<RecitationSubmissionItem[]>([]);
  const [parentSubmissions, setParentSubmissions] = useState<RecitationSubmissionItem[]>([]);
  const [dailyPageTarget, setDailyPageTargetState] = useState<number>(() => {
    const saved = Number(localStorage.getItem('iqraplus_daily_target_v1') || '2');
    return Number.isFinite(saved) && saved >= 0.5 && saved <= 20 ? saved : 2;
  });
  const [reminderEnabled, setReminderEnabledState] = useState<boolean>(
    () => localStorage.getItem('iqraplus_reminder_enabled_v1') === 'true'
  );
  const [reminderTime, setReminderTimeState] = useState<string>(
    () => localStorage.getItem('iqraplus_reminder_time_v1') || '05:30'
  );
  const [bestQuizScore, setBestQuizScore] = useState<number>(() => Number(localCache.bestQuizScore ?? 0));
  const [ustadzThreads, setUstadzThreads] = useState<UstadzThreadItem[]>(() => {
    try {
      const raw = localStorage.getItem('iqraplus_ustadz_threads_v1');
      return raw ? (JSON.parse(raw) as UstadzThreadItem[]) : [];
    } catch {
      return [];
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('iqraplus_ustadz_threads_v1', JSON.stringify(ustadzThreads.slice(0, 40)));
    } catch {
      // ignore storage errors
    }
  }, [ustadzThreads]);

  useEffect(() => {
    try {
      localStorage.setItem('iqraplus_orgs_v1', JSON.stringify(organizations));
      localStorage.setItem('iqraplus_my_classes_v1', JSON.stringify(myClasses));
      localStorage.setItem('iqraplus_joined_classes_v1', JSON.stringify(joinedClasses));
      localStorage.setItem('iqraplus_teacher_members_v1', JSON.stringify(teacherClassMembers));
      localStorage.setItem('iqraplus_my_submissions_v1', JSON.stringify(mySubmissions.slice(0, 60)));
    } catch {
      // ignore storage errors
    }
  }, [organizations, myClasses, joinedClasses, teacherClassMembers, mySubmissions]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Persist guest/offline fallback copy
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_KEY,
        JSON.stringify({
          xp,
          streakDays,
          hearts,
          lastReadSurah,
          lastReadAyah,
          talimProgress,
          tadarusLogs,
          tahsinLogs,
          khatamPlan,
          tahfidzItems,
          bookmarks,
          journals,
          qadhaLogs,
          umrohChecked,
          bestQuizScore,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [xp, streakDays, hearts, lastReadSurah, lastReadAyah, talimProgress, tadarusLogs, tahsinLogs, khatamPlan, tahfidzItems, bookmarks, journals, qadhaLogs, umrohChecked, bestQuizScore]);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('iqraplus_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Sync language & RTL direction on <html>
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Fetch prayer times when city changes
  useEffect(() => {
    let active = true;
    fetchPrayerTimes(city.lat, city.lng, city.method).then((res) => {
      if (active) setPrayerSchedule(res);
    });
    return () => {
      active = false;
    };
  }, [city]);

  // Startup Firestore connection check (runs once on boot)
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  const ensureUserProfile = useCallback(async (u: User) => {
    if (!u.emailVerified) return;
    try {
      const userRef = doc(db, 'users', u.uid);
      const snap = await getDoc(userRef);
      const currentCity = cityRef.current;
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: u.uid,
          displayName: (u.displayName || 'Pembelajar iqra+').slice(0, 100),
          ...(u.email ? { email: u.email.slice(0, 180) } : {}),
          xp: 40,
          streakDays: 1,
          hearts: 5,
          language: 'id',
          city: currentCity.name,
          cityLat: currentCity.lat,
          cityLng: currentCity.lng,
          lastReadSurah: 1,
          lastReadAyah: 1,
          subscriptionTier: 'free',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existing = snap.data();
        if (existing.language !== 'id' && existing.language !== 'en' && existing.language !== 'ar') {
          await updateDoc(userRef, {
            language: 'id',
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      console.warn('Inisialisasi profil Firestore tertunda:', err);
    }
  }, []);

  // Auth listener & profile initialization (runs once on mount — auto-restores session straight to dashboard)
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      if (!u) {
        setUser(null);
        setSubscriptionTier('free');
        setAuthReady(true);
        return;
      }

      try {
        // Ensure a fresh ID token is attached before Firestore listeners/writes fire
        await u.getIdToken();
      } catch {
        // Proceed gracefully if offline and using cached auth session
      }

      await ensureUserProfile(u);

      if (active) {
        setUser(u);
        setAuthReady(true);
        // Never trap an already-authenticated session behind the login modal
        setAuthModalOpen(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [ensureUserProfile]);

  // Real-time Firestore listeners (strictly gated on authReady && uid)
  const uid = user?.uid;

  const refreshEntitlement = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setEntitlement(null);
      return;
    }
    try {
      const token = await current.getIdToken();
      setEntitlement(await fetchEntitlement(token));
    } catch {
      // Keep the last known entitlement when the server cannot be reached.
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setEntitlement(null);
      return;
    }
    void refreshEntitlement();
  }, [authReady, uid, refreshEntitlement]);

  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          if (typeof d.xp === 'number') setXp(d.xp);
          if (typeof d.streakDays === 'number') setStreakDays(d.streakDays);
          if (typeof d.hearts === 'number') setHearts(d.hearts);
          if (typeof d.lastReadSurah === 'number') setLastReadSurah(d.lastReadSurah);
          if (typeof d.lastReadAyah === 'number') setLastReadAyah(d.lastReadAyah);
          setSubscriptionTier(d.subscriptionTier === 'pro' ? 'pro' : 'free');
          if (d.language === 'id' || d.language === 'en' || d.language === 'ar') setLanguageState(d.language);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'talimProgress'), where('ownerId', '==', uid), limit(60)),
        (snap) => {
          const map: Record<string, TalimProgressItem> = {};
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            map[d.lessonId] = {
              lessonId: d.lessonId,
              volume: d.volume,
              score: d.score,
              completed: Boolean(d.completed),
              attempts: d.attempts ?? 1,
            };
          });
          setTalimProgress(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/talimProgress`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'tadarusLogs'), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          const list: TadarusLogItem[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              surahNumber: d.surahNumber,
              surahName: d.surahName,
              fromAyah: d.fromAyah,
              toAyah: d.toAyah,
              pagesRead: d.pagesRead,
              juz: d.juz,
              note: d.note,
              dateKey: d.dateKey,
            });
          });
          list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
          setTadarusLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tadarusLogs`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'tahsinLogs'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const list: TahsinLogItem[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              surahNumber: d.surahNumber,
              ayahNumber: d.ayahNumber,
              surahName: d.surahName,
              overallScore: d.overallScore,
              summary: d.summary,
            });
          });
          setTahsinLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tahsinLogs`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'khatamPlans'), where('ownerId', '==', uid), limit(5)),
        (snap) => {
          const activeDoc = snap.docs[0];
          if (activeDoc) {
            const d = activeDoc.data();
            setKhatamPlan({
              id: activeDoc.id,
              targetDays: d.targetDays,
              totalPages: d.totalPages,
              completedPages: d.completedPages,
              startDate: d.startDate,
              status: d.status,
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/khatamPlans`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'tahfidzItems'), where('ownerId', '==', uid), limit(80)),
        (snap) => {
          const list: TahfidzItemData[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              surahNumber: d.surahNumber,
              surahName: d.surahName,
              ayahNumber: d.ayahNumber,
              stage: d.stage,
              easeFactor: d.easeFactor,
              intervalDays: d.intervalDays,
              reviewCount: d.reviewCount,
              nextReviewDate: d.nextReviewDate,
            });
          });
          setTahfidzItems(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tahfidzItems`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'bookmarks'), where('ownerId', '==', uid), limit(80)),
        (snap) => {
          const list: BookmarkData[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              surahNumber: d.surahNumber,
              surahName: d.surahName,
              ayahNumber: d.ayahNumber,
              label: d.label,
              folder: typeof d.folder === 'string' ? d.folder : undefined,
              note: typeof d.note === 'string' ? d.note : undefined,
            });
          });
          setBookmarks(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bookmarks`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'journals'), where('ownerId', '==', uid), limit(80)),
        (snap) => {
          const list: JournalEntryData[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              surahNumber: d.surahNumber,
              surahName: d.surahName,
              ayahNumber: d.ayahNumber,
              title: d.title,
              mood: d.mood,
              reflection: d.reflection,
              actionStep: d.actionStep,
              dateDisplay: d.createdAt?.toDate
                ? d.createdAt.toDate().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
                : undefined,
            });
          });
          setJournals(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/journals`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'qadhaLogs'), where('ownerId', '==', uid), limit(120)),
        (snap) => {
          const map: Record<string, QadhaLogData> = {};
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            map[d.dateKey] = {
              dateKey: d.dateKey,
              status: d.status,
              note: d.note,
            };
          });
          setQadhaLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/qadhaLogs`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'checklists', 'umroh'),
        (snap) => {
          if (snap.exists()) {
            const ids = snap.data().checkedIds;
            if (Array.isArray(ids)) setUmrohChecked(ids);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/checklists/umroh`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'ustadzThreads'), where('ownerId', '==', uid), limit(60)),
        (snap) => {
          const list: UstadzThreadItem[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            let parsedSources: UstadzSourceItem[] | undefined;
            if (typeof d.sourcesJson === 'string' && d.sourcesJson.trim()) {
              try {
                const raw = JSON.parse(d.sourcesJson);
                if (Array.isArray(raw)) {
                  parsedSources = raw.filter(
                    (s): s is UstadzSourceItem =>
                      Boolean(s && typeof s.citation === 'string' && typeof s.title === 'string')
                  );
                }
              } catch {
                // ignore malformed serialized sources
              }
            }
            const createdMs = d.createdAt?.toMillis ? d.createdAt.toMillis() : 0;
            list.push({
              id: docSnap.id,
              topic: String(d.topic ?? 'Umum'),
              question: String(d.question ?? ''),
              answer: String(d.answer ?? ''),
              references: Array.isArray(d.references) ? d.references.map(String) : [],
              followUps: Array.isArray(d.followUps) ? d.followUps.map(String) : [],
              note: typeof d.note === 'string' ? d.note : '',
              ragStatus:
                d.ragStatus === 'grounded' || d.ragStatus === 'insufficient_references'
                  ? d.ragStatus
                  : undefined,
              sources: parsedSources,
              createdAt: d.createdAt?.toDate
                ? d.createdAt.toDate().toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '',
              _sortMs: createdMs,
            } as UstadzThreadItem & { _sortMs: number });
          });
          list.sort((a, b) => ((b as { _sortMs?: number })._sortMs ?? 0) - ((a as { _sortMs?: number })._sortMs ?? 0));
          setUstadzThreads(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/ustadzThreads`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'leaderboard'), where('xp', '>=', 0), orderBy('xp', 'desc'), limit(10)),
        (snap) => {
          const list: LeaderboardRow[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              uid: d.uid,
              displayName: d.displayName,
              xp: d.xp,
              streakDays: d.streakDays,
              bestQuizScore: d.bestQuizScore,
            });
          });
          setLeaderboard(list);
        },
        () => {
          // Graceful ignore if leaderboard index isn't ready yet
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'organizations'), where('ownerId', '==', uid), limit(20)),
        (snap) => {
          const list: OrganizationItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              orgId: d.orgId || ds.id,
              ownerId: d.ownerId,
              name: d.name,
              type: d.type,
              city: d.city,
            });
          });
          setOrganizations(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'classes'), where('teacherId', '==', uid), limit(40)),
        (snap) => {
          const list: ClassroomItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              classId: d.classId || ds.id,
              teacherId: d.teacherId,
              teacherName: d.teacherName,
              orgId: d.orgId,
              name: d.name,
              description: d.description,
              targetJilid: d.targetJilid,
              inviteToken: d.inviteToken,
              status: d.status,
            });
          });
          setMyClasses(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'classMembers'), where('userId', '==', uid), limit(40)),
        (snap) => {
          const list: ClassMemberItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              memberId: d.memberId || ds.id,
              classId: d.classId,
              className: d.className,
              inviteToken: d.inviteToken,
              teacherId: d.teacherId,
              userId: d.userId,
              displayName: d.displayName,
              memberRole: d.memberRole,
              currentJilid: d.currentJilid,
              xp: d.xp,
              streakDays: d.streakDays,
            });
          });
          setJoinedClasses(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'classMembers'), where('teacherId', '==', uid), limit(100)),
        (snap) => {
          const list: ClassMemberItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              memberId: d.memberId || ds.id,
              classId: d.classId,
              className: d.className,
              inviteToken: d.inviteToken,
              teacherId: d.teacherId,
              userId: d.userId,
              displayName: d.displayName,
              memberRole: d.memberRole,
              currentJilid: d.currentJilid,
              xp: d.xp,
              streakDays: d.streakDays,
            });
          });
          setTeacherClassMembers(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'recitationSubmissions'), where('studentId', '==', uid), limit(50)),
        (snap) => {
          const list: RecitationSubmissionItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              submissionId: d.submissionId || ds.id,
              classId: d.classId,
              className: d.className,
              teacherId: d.teacherId,
              studentId: d.studentId,
              studentName: d.studentName,
              surahNumber: d.surahNumber,
              ayahNumber: d.ayahNumber,
              surahName: d.surahName,
              source: d.source,
              flagCount: d.flagCount ?? 0,
              durationSec: d.durationSec ?? 0,
              status: d.status,
              reviewTag: d.reviewTag,
              teacherNote: d.teacherNote,
              studentNote: d.studentNote,
              dateKey: d.dateKey,
            });
          });
          list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
          setMySubmissions(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'recitationSubmissions'), where('teacherId', '==', uid), limit(100)),
        (snap) => {
          const list: RecitationSubmissionItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              submissionId: d.submissionId || ds.id,
              classId: d.classId,
              className: d.className,
              teacherId: d.teacherId,
              studentId: d.studentId,
              studentName: d.studentName,
              surahNumber: d.surahNumber,
              ayahNumber: d.ayahNumber,
              surahName: d.surahName,
              source: d.source,
              flagCount: d.flagCount ?? 0,
              durationSec: d.durationSec ?? 0,
              status: d.status,
              reviewTag: d.reviewTag,
              teacherNote: d.teacherNote,
              studentNote: d.studentNote,
              dateKey: d.dateKey,
            });
          });
          list.sort((a, b) => {
            if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
            return b.dateKey.localeCompare(a.dateKey);
          });
          setTeacherSubmissions(list);
        },
        () => {}
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  // Parent view listener: subscribe per joined parent classId (enforced by isClassParent rule)
  const parentClassIdsKey = joinedClasses
    .filter((m) => m.memberRole === 'orangtua')
    .map((m) => m.classId)
    .sort()
    .join(',');

  useEffect(() => {
    if (!authReady || !uid || !parentClassIdsKey) {
      setParentSubmissions([]);
      return;
    }
    const classIds = parentClassIdsKey.split(',').filter(Boolean).slice(0, 10);
    const byClass = new Map<string, RecitationSubmissionItem[]>();
    const syncMerged = () => {
      const merged: RecitationSubmissionItem[] = [];
      byClass.forEach((arr) => merged.push(...arr));
      merged.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      setParentSubmissions(merged);
    };

    const unsubs = classIds.map((cid) =>
      onSnapshot(
        query(collection(db, 'recitationSubmissions'), where('classId', '==', cid), limit(60)),
        (snap) => {
          const list: RecitationSubmissionItem[] = [];
          snap.forEach((ds) => {
            const d = ds.data();
            list.push({
              submissionId: d.submissionId || ds.id,
              classId: d.classId,
              className: d.className,
              teacherId: d.teacherId,
              studentId: d.studentId,
              studentName: d.studentName,
              surahNumber: d.surahNumber,
              ayahNumber: d.ayahNumber,
              surahName: d.surahName,
              source: d.source,
              flagCount: d.flagCount ?? 0,
              durationSec: d.durationSec ?? 0,
              status: d.status,
              reviewTag: d.reviewTag,
              teacherNote: d.teacherNote,
              studentNote: d.studentNote,
              dateKey: d.dateKey,
            });
          });
          byClass.set(cid, list);
          syncMerged();
        },
        () => {}
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, parentClassIdsKey]);

  const openAuthModal = useCallback(
    (mode: 'signin' | 'signup' = 'signin') => {
      // If already signed in, go straight to the dashboard without prompting login again
      if (auth.currentUser) {
        setAuthModalOpen(false);
        setView('home');
        return;
      }
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const formatAuthError = (err: unknown): { code: string; message: string } => {
    const code = (err as { code?: string })?.code ?? '';
    switch (code) {
      case 'auth/email-already-in-use':
        return { code, message: 'Email ini sudah terdaftar. Silakan masuk menggunakan tab Masuk.' };
      case 'auth/invalid-email':
        return { code, message: 'Format alamat email tidak valid.' };
      case 'auth/weak-password':
        return { code, message: 'Kata sandi minimal 6 karakter. Gunakan kombinasi huruf dan angka.' };
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return { code, message: 'Email atau kata sandi tidak cocok. Belum punya akun? Silakan daftar.' };
      case 'auth/too-many-requests':
        return { code, message: 'Terlalu banyak percobaan. Silakan tunggu sebentar lalu coba lagi.' };
      case 'auth/operation-not-allowed':
        return {
          code,
          message:
            'Metode Email/Kata Sandi belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password).',
        };
      case 'auth/network-request-failed':
        return { code, message: 'Koneksi jaringan terputus. Periksa internet Anda lalu coba lagi.' };
      case 'auth/permission-denied-on-the-service':
        return {
          code,
          message:
            'Layanan Identity Toolkit API ditolak (403) pada proyek Firebase. Aktifkan Identity Toolkit API & izinkan API key di Google Cloud Console.',
        };
      case 'auth/unauthorized-domain':
        return { code, message: 'Domain ini belum diizinkan di Firebase Authentication → Authorized domains.' };
      case 'auth/popup-blocked':
        return { code, message: 'Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.' };
      case 'auth/popup-closed-by-user':
        return { code, message: 'Login dibatalkan.' };
      default:
        return { code, message: err instanceof Error ? err.message : 'Terjadi kendala saat autentikasi.' };
    }
  };

  const signInWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      setView('home');
      if (!cred.user.emailVerified) {
        showToast('Akun masuk, namun email belum terverifikasi untuk sinkronisasi cloud.');
      } else {
        showToast('Berhasil masuk. Selamat datang di dashboard iqra+.');
      }
    } catch (err: unknown) {
      const { code, message } = formatAuthError(err);
      console.error('Google Sign-In Error:', code, err);
      showToast(message);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await ensureUserProfile(cred.user);
      setUser(cred.user);
      setAuthModalOpen(false);
      setView('home');
      if (!cred.user.emailVerified) {
        showToast('Berhasil masuk. Verifikasi email Anda di Pengaturan untuk sinkronisasi cloud.');
      } else {
        showToast('Berhasil masuk. Selamat datang kembali di iqra+.');
      }
      return { ok: true };
    } catch (err: unknown) {
      const { code, message } = formatAuthError(err);
      return { ok: false, errorCode: code, message };
    }
  };

  const signUpWithEmail = async (
    displayName: string,
    email: string,
    password: string,
    role: AccountRole
  ) => {
    const cleanName = displayName.trim().slice(0, 100);
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      return { ok: false, message: 'Nama lengkap minimal 2 karakter.' };
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName });
      setActiveRoleState(role);
      try {
        localStorage.setItem('iqraplus_role_v1', role);
      } catch {
        // ignore storage errors
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-blocking if rate-limited
      }
      setUser(auth.currentUser ?? cred.user);
      setAuthRevision((n) => n + 1);
      setAuthModalOpen(false);
      setView('home');
      showToast('Akun berhasil dibuat! Cek email Anda untuk verifikasi sinkronisasi cloud.');
      return { ok: true };
    } catch (err: unknown) {
      const { code, message } = formatAuthError(err);
      return { ok: false, errorCode: code, message };
    }
  };

  const sendPasswordReset = async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { ok: false, message: 'Masukkan alamat email terlebih dahulu.' };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      showToast('Tautan reset kata sandi telah dikirim ke email Anda.');
      return { ok: true };
    } catch (err: unknown) {
      const { code, message } = formatAuthError(err);
      return { ok: false, errorCode: code, message };
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Email verifikasi telah dikirim ulang. Cek kotak masuk atau folder spam.');
    } catch (err: unknown) {
      const { message } = formatAuthError(err);
      showToast(message);
    }
  };

  const refreshUserVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      setAuthRevision((n) => n + 1);
      if (refreshed?.emailVerified) {
        await ensureUserProfile(refreshed);
        showToast('Email terverifikasi! Sinkronisasi cloud Firestore aktif.');
        return true;
      }
      showToast('Email belum terverifikasi. Silakan klik tautan di email Anda terlebih dahulu.');
      return false;
    } catch {
      showToast('Gagal memeriksa status verifikasi. Coba beberapa saat lagi.');
      return false;
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
    showToast('Anda telah keluar.');
  };

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    localStorage.setItem('iqraplus_lang', lang);
    if (user?.emailVerified) {
      updateDoc(doc(db, 'users', user.uid), { language: lang, updatedAt: serverTimestamp() }).catch(() => {});
    }
  };

  const setCity = (c: CityPreset) => {
    setCityState(c);
    localStorage.setItem('iqraplus_city', c.name);
    if (user?.emailVerified) {
      updateDoc(doc(db, 'users', user.uid), {
        city: c.name,
        cityLat: c.lat,
        cityLng: c.lng,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const syncLeaderboard = async (nextXp: number, nextBestQuiz = bestQuizScore) => {
    if (!user?.emailVerified) return;
    try {
      const ref = doc(db, 'leaderboard', user.uid);
      const snap = await getDoc(ref);
      const payload = {
        uid: user.uid,
        displayName: (user.displayName || 'Pembelajar').slice(0, 80),
        xp: Math.min(10000000, Math.max(0, Math.round(nextXp))),
        streakDays,
        bestQuizScore: Math.min(1000, Math.max(0, Math.round(nextBestQuiz))),
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, {
          displayName: payload.displayName,
          xp: payload.xp,
          streakDays: payload.streakDays,
          bestQuizScore: payload.bestQuizScore,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, payload);
      }
    } catch {
      // non-blocking
    }
  };

  const addXp = async (amount: number) => {
    const nextXp = Math.min(10000000, Math.max(0, Math.round(xp + amount)));
    setXp(nextXp);
    if (user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { xp: nextXp, updatedAt: serverTimestamp() });
        await syncLeaderboard(nextXp);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        } catch {
          showToast('Sinkronisasi XP tertunda (izin Firestore perlu diperiksa).');
        }
      }
    }
  };

  const loseHeart = () => {
    setHearts((prev) => Math.max(0, prev - 1));
  };

  const refillHearts = () => {
    setHearts(5);
    if (user?.emailVerified) {
      updateDoc(doc(db, 'users', user.uid), { hearts: 5, updatedAt: serverTimestamp() }).catch(() => {});
    }
  };

  const saveLastRead = async (surah: number, ayah: number) => {
    setLastReadSurah(surah);
    setLastReadAyah(ayah);
    if (user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          lastReadSurah: surah,
          lastReadAyah: ayah,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking
      }
    }
  };

  const saveTalimProgress = async (item: TalimProgressItem) => {
    const prev = talimProgress[item.lessonId];
    const merged: TalimProgressItem = {
      ...item,
      attempts: (prev?.attempts ?? 0) + 1,
      score: Math.max(prev?.score ?? 0, item.score),
      completed: prev?.completed || item.completed,
    };
    setTalimProgress((curr) => ({ ...curr, [item.lessonId]: merged }));
    if (user?.emailVerified) {
      const id = sanitizeId(item.lessonId);
      const ref = doc(db, 'users', user.uid, 'talimProgress', id);
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            score: merged.score,
            completed: merged.completed,
            attempts: merged.attempts,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            lessonId: id,
            volume: item.volume,
            score: merged.score,
            completed: merged.completed,
            attempts: merged.attempts,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/talimProgress/${id}`);
      }
    }
  };

  const addTadarusLog = async (log: Omit<TadarusLogItem, 'id'>) => {
    const id = `td_${Date.now()}`;
    const newLog: TadarusLogItem = { ...log, id };
    setTadarusLogs((prev) => [newLog, ...prev]);

    const nextPages = khatamPlan ? Math.min(khatamPlan.totalPages, khatamPlan.completedPages + log.pagesRead) : log.pagesRead;
    if (khatamPlan && khatamPlan.status === 'active') {
      const nextStatus: 'active' | 'completed' = nextPages >= khatamPlan.totalPages ? 'completed' : 'active';
      setKhatamPlan({ ...khatamPlan, completedPages: nextPages, status: nextStatus });
    }

    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'tadarusLogs', id), {
          ownerId: user.uid,
          surahNumber: log.surahNumber,
          surahName: log.surahName.slice(0, 80),
          fromAyah: log.fromAyah,
          toAyah: log.toAyah,
          pagesRead: log.pagesRead,
          juz: log.juz,
          ...(log.note ? { note: log.note.slice(0, 300) } : {}),
          dateKey: log.dateKey,
          createdAt: serverTimestamp(),
        });
        if (khatamPlan && khatamPlan.status === 'active') {
          await updateDoc(doc(db, 'users', user.uid, 'khatamPlans', khatamPlan.id), {
            completedPages: nextPages,
            status: nextPages >= khatamPlan.totalPages ? 'completed' : 'active',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/tadarusLogs/${id}`);
      }
    }
    showToast('Setoran tadarus berhasil dicatat.');
  };

  const addTahsinLog = async (log: Omit<TahsinLogItem, 'id'>) => {
    const id = `ts_${Date.now()}`;
    setTahsinLogs((prev) => [{ ...log, id }, ...prev].slice(0, 30));
    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'tahsinLogs', id), {
          ownerId: user.uid,
          surahNumber: log.surahNumber,
          ayahNumber: log.ayahNumber,
          surahName: log.surahName.slice(0, 80),
          overallScore: Math.round(Math.min(100, Math.max(0, log.overallScore))),
          summary: log.summary.slice(0, 600),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/tahsinLogs/${id}`);
      }
    }
  };

  const saveKhatamPlan = async (targetDays: number) => {
    const id = 'active_plan';
    const plan: KhatamPlanItem = {
      id,
      targetDays: Math.min(365, Math.max(1, targetDays)),
      totalPages: 604,
      completedPages: 0,
      startDate: todayKey(),
      status: 'active',
    };
    setKhatamPlan(plan);
    if (user?.emailVerified) {
      try {
        const ref = doc(db, 'users', user.uid, 'khatamPlans', id);
        const snap = await getDoc(ref);
        if (snap.exists() && snap.data().status !== 'completed') {
          await updateDoc(ref, {
            targetDays: plan.targetDays,
            completedPages: 0,
            startDate: plan.startDate,
            status: 'active',
            updatedAt: serverTimestamp(),
          });
        } else {
          const newId = snap.exists() ? `plan_${Date.now()}` : id;
          setKhatamPlan({ ...plan, id: newId });
          await setDoc(doc(db, 'users', user.uid, 'khatamPlans', newId), {
            ownerId: user.uid,
            targetDays: plan.targetDays,
            totalPages: 604,
            completedPages: 0,
            startDate: plan.startDate,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/khatamPlans`);
      }
    }
    showToast(`Target khatam ${targetDays} hari disimpan.`);
  };

  const addTahfidzItem = async (surahNumber: number, surahName: string, ayahNumber: number) => {
    const id = `tf_${surahNumber}_${ayahNumber}`;
    if (tahfidzItems.some((t) => t.id === id)) {
      showToast('Ayat sudah ada di antrean murojaah.');
      return;
    }
    const item: TahfidzItemData = {
      id,
      surahNumber,
      surahName,
      ayahNumber,
      stage: 'baru',
      easeFactor: 2.5,
      intervalDays: 1,
      reviewCount: 0,
      nextReviewDate: todayKey(),
    };
    setTahfidzItems((prev) => [item, ...prev]);
    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'tahfidzItems', id), {
          ownerId: user.uid,
          surahNumber,
          surahName: surahName.slice(0, 80),
          ayahNumber,
          stage: 'baru',
          easeFactor: 2.5,
          intervalDays: 1,
          reviewCount: 0,
          nextReviewDate: item.nextReviewDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/tahfidzItems/${id}`);
      }
    }
    showToast(`QS. ${surahName}:${ayahNumber} ditambahkan ke hafalan.`);
  };

  const reviewTahfidzItem = async (itemId: string, quality: 'ulang' | 'lumayan' | 'lancar') => {
    const current = tahfidzItems.find((t) => t.id === itemId);
    if (!current) return;

    let ease = current.easeFactor;
    let interval = current.intervalDays;
    let stage: TahfidzItemData['stage'] = current.stage;

    if (quality === 'ulang') {
      interval = 1;
      ease = Math.max(1.3, ease - 0.2);
      stage = 'baru';
    } else if (quality === 'lumayan') {
      interval = Math.max(2, Math.round(interval * 1.3));
      stage = current.reviewCount >= 1 ? 'proses' : 'baru';
    } else {
      interval = Math.min(365, Math.max(3, Math.round(interval * ease)));
      ease = Math.min(4.0, ease + 0.1);
      stage = interval >= 14 ? 'mutqin' : interval >= 5 ? 'kuat' : 'proses';
    }

    const updated: TahfidzItemData = {
      ...current,
      easeFactor: Number(ease.toFixed(2)),
      intervalDays: interval,
      stage,
      reviewCount: current.reviewCount + 1,
      nextReviewDate: addDaysKey(interval),
    };
    setTahfidzItems((prev) => prev.map((t) => (t.id === itemId ? updated : t)));

    if (user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid, 'tahfidzItems', itemId), {
          stage: updated.stage,
          easeFactor: updated.easeFactor,
          intervalDays: updated.intervalDays,
          reviewCount: updated.reviewCount,
          nextReviewDate: updated.nextReviewDate,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/tahfidzItems/${itemId}`);
      }
    }
    showToast(`Jadwal murojaah berikutnya dalam ${interval} hari.`);
  };

  const deleteTahfidzItem = async (itemId: string) => {
    setTahfidzItems((prev) => prev.filter((t) => t.id !== itemId));
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'tahfidzItems', itemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/tahfidzItems/${itemId}`);
      }
    }
    showToast('Ayat dihapus dari antrean murojaah.');
  };

  const saveUstadzThread = async (
    thread: Omit<UstadzThreadItem, 'id' | 'createdAt'> & { createdAt?: string }
  ) => {
    const id = `uz_${Date.now()}`;
    const safeSources = Array.isArray(thread.sources)
      ? thread.sources
          .slice(0, 6)
          .map((s) => ({
            provider: s.provider,
            title: String(s.title ?? '').slice(0, 120),
            citation: String(s.citation ?? '').slice(0, 200),
            ...(s.url && /^https:\/\//i.test(s.url) ? { url: s.url.slice(0, 300) } : {}),
          }))
      : [];
    const safeSourcesJson = safeSources.length > 0 ? JSON.stringify(safeSources).slice(0, 4000) : undefined;
    const displayCreatedAt =
      thread.createdAt ||
      new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    const localItem: UstadzThreadItem = {
      id,
      topic: thread.topic.slice(0, 60),
      question: thread.question.slice(0, 1000),
      answer: thread.answer.slice(0, 6000),
      references: thread.references.slice(0, 8).map((r) => r.slice(0, 250)),
      followUps: thread.followUps.slice(0, 5).map((f) => f.slice(0, 200)),
      note: (thread.note || '').slice(0, 500),
      ragStatus: thread.ragStatus,
      sources: safeSources,
      createdAt: displayCreatedAt,
    };
    setUstadzThreads((prev) => [localItem, ...prev].slice(0, 60));

    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'ustadzThreads', id), {
          ownerId: user.uid,
          topic: localItem.topic,
          question: localItem.question,
          answer: localItem.answer,
          references: localItem.references,
          followUps: localItem.followUps,
          ...(localItem.note ? { note: localItem.note } : {}),
          ...(localItem.ragStatus ? { ragStatus: localItem.ragStatus } : {}),
          ...(safeSourcesJson ? { sourcesJson: safeSourcesJson } : {}),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/ustadzThreads/${id}`);
      }
    }
  };

  const deleteUstadzThread = async (id: string) => {
    setUstadzThreads((prev) => prev.filter((t) => t.id !== id));
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'ustadzThreads', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/ustadzThreads/${id}`);
      }
    }
  };

  const toggleBookmark = async (
    surahNumber: number,
    surahName: string,
    ayahNumber: number,
    opts?: { folder?: string; note?: string }
  ) => {
    const id = `bm_${surahNumber}_${ayahNumber}`;
    const exists = bookmarks.some((b) => b.id === id);
    if (exists && !opts) {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      if (user?.emailVerified) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/bookmarks/${id}`);
        }
      }
      showToast(language === 'en' ? 'Bookmark removed.' : language === 'ar' ? 'تم حذف العلامة.' : 'Penanda ayat dihapus.');
    } else if (exists && opts) {
      await updateBookmarkMeta(id, opts);
    } else {
      const cleanFolder = opts?.folder?.trim().slice(0, 60) || undefined;
      const cleanNote = opts?.note?.trim().slice(0, 500) || undefined;
      const bm: BookmarkData = {
        id,
        surahNumber,
        surahName,
        ayahNumber,
        label: `${surahName} : ${ayahNumber}`,
        ...(cleanFolder ? { folder: cleanFolder } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
      };
      setBookmarks((prev) => [bm, ...prev]);
      if (user?.emailVerified) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'bookmarks', id), {
            ownerId: user.uid,
            surahNumber,
            surahName: surahName.slice(0, 80),
            ayahNumber,
            label: bm.label,
            ...(cleanFolder ? { folder: cleanFolder } : {}),
            ...(cleanNote ? { note: cleanNote } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/bookmarks/${id}`);
        }
      }
      showToast(
        language === 'en'
          ? `Bookmarked QS. ${surahName}:${ayahNumber}.`
          : language === 'ar'
            ? `تم حفظ علامة ${surahName}:${ayahNumber}.`
            : `Ayat QS. ${surahName}:${ayahNumber} ditandai.`
      );
    }
  };

  const updateBookmarkMeta = async (
    id: string,
    meta: { folder?: string; note?: string; label?: string }
  ) => {
    const cleanFolder = meta.folder !== undefined ? meta.folder.trim().slice(0, 60) : undefined;
    const cleanNote = meta.note !== undefined ? meta.note.trim().slice(0, 500) : undefined;
    const cleanLabel = meta.label !== undefined ? meta.label.trim().slice(0, 120) : undefined;

    setBookmarks((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              ...(cleanFolder !== undefined ? { folder: cleanFolder || undefined } : {}),
              ...(cleanNote !== undefined ? { note: cleanNote || undefined } : {}),
              ...(cleanLabel !== undefined ? { label: cleanLabel || `${b.surahName} : ${b.ayahNumber}` } : {}),
            }
          : b
      )
    );

    if (user?.emailVerified) {
      try {
        const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (cleanFolder !== undefined) patch.folder = cleanFolder;
        if (cleanNote !== undefined) patch.note = cleanNote;
        if (cleanLabel !== undefined) patch.label = cleanLabel;
        await updateDoc(doc(db, 'users', user.uid, 'bookmarks', id), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/bookmarks/${id}`);
      }
    }
    showToast(
      language === 'en'
        ? 'Bookmark updated.'
        : language === 'ar'
          ? 'تم تحديث العلامة.'
          : 'Penanda ayat diperbarui.'
    );
  };

  const deleteBookmark = async (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/bookmarks/${id}`);
      }
    }
    showToast(language === 'en' ? 'Bookmark removed.' : language === 'ar' ? 'تم حذف العلامة.' : 'Penanda ayat dihapus.');
  };

  const saveJournal = async (entry: Omit<JournalEntryData, 'id'>, existingId?: string) => {
    const id = existingId || `jn_${Date.now()}`;
    const displayEntry: JournalEntryData = {
      ...entry,
      id,
      dateDisplay: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    };
    setJournals((prev) =>
      existingId ? prev.map((j) => (j.id === existingId ? displayEntry : j)) : [displayEntry, ...prev]
    );

    if (user?.emailVerified) {
      try {
        const ref = doc(db, 'users', user.uid, 'journals', id);
        if (existingId) {
          await updateDoc(ref, {
            surahNumber: entry.surahNumber,
            surahName: entry.surahName.slice(0, 80),
            ayahNumber: entry.ayahNumber,
            title: entry.title.slice(0, 140),
            mood: entry.mood,
            reflection: entry.reflection.slice(0, 2000),
            ...(entry.actionStep ? { actionStep: entry.actionStep.slice(0, 500) } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            surahNumber: entry.surahNumber,
            surahName: entry.surahName.slice(0, 80),
            ayahNumber: entry.ayahNumber,
            title: entry.title.slice(0, 140),
            mood: entry.mood,
            reflection: entry.reflection.slice(0, 2000),
            ...(entry.actionStep ? { actionStep: entry.actionStep.slice(0, 500) } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/journals/${id}`);
      }
    }
    showToast('Refleksi Tadabbur tersimpan.');
  };

  const deleteJournal = async (id: string) => {
    setJournals((prev) => prev.filter((j) => j.id !== id));
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'journals', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/journals/${id}`);
      }
    }
    showToast('Jurnal dihapus.');
  };

  const saveQadhaLog = async (dateKey: string, status: 'scheduled' | 'completed', note?: string) => {
    const exists = Boolean(qadhaLogs[dateKey]);
    setQadhaLogs((prev) => ({ ...prev, [dateKey]: { dateKey, status, note } }));
    if (user?.emailVerified) {
      try {
        const ref = doc(db, 'users', user.uid, 'qadhaLogs', dateKey);
        if (exists) {
          await updateDoc(ref, {
            status,
            ...(note ? { note: note.slice(0, 200) } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            dateKey,
            status,
            ...(note ? { note: note.slice(0, 200) } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/qadhaLogs/${dateKey}`);
      }
    }
  };

  const deleteQadhaLog = async (dateKey: string) => {
    setQadhaLogs((prev) => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'qadhaLogs', dateKey));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/qadhaLogs/${dateKey}`);
      }
    }
  };

  const toggleUmrohCheck = async (id: string) => {
    const next = umrohChecked.includes(id)
      ? umrohChecked.filter((x) => x !== id)
      : [...umrohChecked, id].slice(0, 40);
    setUmrohChecked(next);
    if (user?.emailVerified) {
      try {
        const ref = doc(db, 'users', user.uid, 'checklists', 'umroh');
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, { checkedIds: next, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            checklistId: 'umroh',
            checkedIds: next,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/checklists/umroh`);
      }
    }
  };

  const saveTasbihLog = async (phrase: string, count: number, target: number) => {
    if (user?.emailVerified && count > 0) {
      const id = `tb_${Date.now()}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'tasbihLogs', id), {
          ownerId: user.uid,
          phrase: phrase.slice(0, 120),
          count: Math.round(count),
          target: Math.round(target),
          createdAt: serverTimestamp(),
        });
        showToast(`Dzikir ${count}x tersimpan.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/tasbihLogs/${id}`);
      }
    } else {
      showToast(`Target dzikir ${count}x tercapai.`);
    }
  };

  const saveQuizScore = async (narratorFilter: string, score: number, totalQuestions: number) => {
    const nextBest = Math.max(bestQuizScore, score);
    setBestQuizScore(nextBest);
    if (user?.emailVerified) {
      const id = `qz_${Date.now()}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'quizScores', id), {
          ownerId: user.uid,
          narratorFilter: narratorFilter.slice(0, 60),
          score: Math.round(score),
          totalQuestions: Math.round(totalQuestions),
          createdAt: serverTimestamp(),
        });
        await syncLeaderboard(xp + score * 5, nextBest);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/quizScores/${id}`);
      }
    }
  };

  const setActiveRole = (role: AccountRole) => {
    setActiveRoleState(role);
    localStorage.setItem('iqraplus_role_v1', role);
  };

  const applyPlacementLevel = async (level: number) => {
    const safeLevel = Math.min(6, Math.max(1, Math.round(level)));
    setPlacementLevelState(safeLevel);
    localStorage.setItem('iqraplus_placement_level_v1', String(safeLevel));
    // Mark prior Jilid lessons as passed so learner starts at their placed level
    const priorLessons: { id: string; volume: number }[] = [
      { id: 'j1-l1', volume: 1 },
      { id: 'j1-l2', volume: 1 },
      { id: 'j2-l1', volume: 2 },
      { id: 'j3-l1', volume: 3 },
      { id: 'j4-l1', volume: 4 },
      { id: 'j5-l1', volume: 5 },
      { id: 'j6-l1', volume: 6 },
    ].filter((l) => l.volume < safeLevel);

    for (const pl of priorLessons) {
      if (!talimProgress[pl.id]?.completed) {
        await saveTalimProgress({
          lessonId: pl.id,
          volume: pl.volume,
          score: 100,
          completed: true,
          attempts: 1,
        });
      }
    }
    showToast(`Penempatan selesai! Anda langsung dimulai di Jilid ${safeLevel}.`);
  };

  const generateToken = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  };

  const createOrganization = async (name: string, type: OrganizationItem['type'], cityName?: string) => {
    const orgId = `org_${Date.now()}`;
    const ownerId = user?.uid || 'local_owner';
    const item: OrganizationItem = {
      orgId,
      ownerId,
      name: name.trim().slice(0, 100),
      type,
      ...(cityName?.trim() ? { city: cityName.trim().slice(0, 80) } : {}),
    };
    setOrganizations((prev) => [item, ...prev]);
    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'organizations', orgId), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Org sync pending:', err);
      }
    }
    showToast(`Institusi "${item.name}" berhasil dibuat.`);
  };

  const createClassroom = async (
    name: string,
    targetJilid: number,
    description?: string,
    orgId?: string
  ): Promise<ClassroomItem> => {
    const classId = `cls_${Date.now()}`;
    const teacherId = user?.uid || 'local_teacher';
    const teacherName = (user?.displayName || 'Ustadz / Guru iqra+').slice(0, 100);
    const inviteToken = generateToken();
    const item: ClassroomItem = {
      classId,
      teacherId,
      teacherName,
      ...(orgId ? { orgId: orgId.slice(0, 64) } : {}),
      name: name.trim().slice(0, 100),
      ...(description?.trim() ? { description: description.trim().slice(0, 240) } : {}),
      targetJilid: Math.min(6, Math.max(1, Math.round(targetJilid))),
      inviteToken,
      status: 'active',
    };
    setMyClasses((prev) => [item, ...prev]);
    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'classes', classId), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Class sync pending:', err);
      }
    }
    showToast(`Kelas "${item.name}" dibuka · Token: ${inviteToken}`);
    return item;
  };

  const regenerateClassToken = async (classId: string) => {
    const nextToken = generateToken();
    setMyClasses((prev) =>
      prev.map((c) => (c.classId === classId ? { ...c, inviteToken: nextToken } : c))
    );
    if (user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'classes', classId), {
          inviteToken: nextToken,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Token update pending:', err);
      }
    }
    showToast(`Token baru: ${nextToken}`);
  };

  const joinClassByToken = async (
    rawToken: string,
    role: 'santri' | 'orangtua'
  ): Promise<{ ok: boolean; message: string }> => {
    const token = rawToken.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(token)) {
      return { ok: false, message: 'Token harus terdiri dari 6 huruf/angka.' };
    }

    let targetClass: ClassroomItem | null =
      myClasses.find((c) => c.inviteToken === token && c.status === 'active') ?? null;

    if (!targetClass && user?.emailVerified) {
      try {
        const snap = await getDocs(
          query(collection(db, 'classes'), where('inviteToken', '==', token), limit(1))
        );
        const found = snap.docs[0];
        if (found) {
          const d = found.data();
          targetClass = {
            classId: d.classId || found.id,
            teacherId: d.teacherId,
            teacherName: d.teacherName,
            orgId: d.orgId,
            name: d.name,
            description: d.description,
            targetJilid: d.targetJilid,
            inviteToken: d.inviteToken,
            status: d.status,
          };
        }
      } catch (err) {
        console.warn('Token lookup error:', err);
      }
    }

    if (!targetClass) {
      return {
        ok: false,
        message: 'Kelas dengan token tersebut tidak ditemukan. Periksa kembali token dari guru/ustadz.',
      };
    }

    const memberUserId = user?.uid || 'local_learner';
    const memberId = sanitizeId(`${targetClass.classId}_${memberUserId}`);
    const member: ClassMemberItem = {
      memberId,
      classId: targetClass.classId,
      className: targetClass.name,
      inviteToken: targetClass.inviteToken,
      teacherId: targetClass.teacherId,
      userId: memberUserId,
      displayName: (user?.displayName || (role === 'orangtua' ? 'Wali Santri' : 'Santri iqra+')).slice(0, 100),
      memberRole: role,
      currentJilid: placementLevel ?? 1,
      xp: Math.round(xp),
      streakDays: Math.round(streakDays),
    };

    setJoinedClasses((prev) => [member, ...prev.filter((m) => m.memberId !== memberId)]);
    if (targetClass.teacherId === memberUserId) {
      setTeacherClassMembers((prev) => [member, ...prev.filter((m) => m.memberId !== memberId)]);
    }

    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'classMembers', memberId), {
          ...member,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Join class sync pending:', err);
      }
    }
    showToast(`Berhasil bergabung ke kelas "${targetClass.name}".`);
    return { ok: true, message: `Berhasil bergabung ke kelas "${targetClass.name}".` };
  };

  const removeClassMember = async (memberId: string) => {
    setJoinedClasses((prev) => prev.filter((m) => m.memberId !== memberId));
    setTeacherClassMembers((prev) => prev.filter((m) => m.memberId !== memberId));
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'classMembers', memberId));
      } catch (err) {
        console.warn('Remove member pending:', err);
      }
    }
    showToast('Anggota kelas dihapus.');
  };

  const submitRecitationForReview = async (input: {
    classId: string;
    surahNumber: number;
    ayahNumber: number;
    surahName: string;
    source: 'quranlab' | 'nabr' | 'manual';
    flagCount: number;
    durationSec: number;
    studentNote?: string;
  }): Promise<{ ok: boolean; message: string }> => {
    const joined = joinedClasses.find((m) => m.classId === input.classId);
    const localOwn = myClasses.find((c) => c.classId === input.classId);
    const targetClass = joined
      ? { classId: joined.classId, className: joined.className, teacherId: joined.teacherId }
      : localOwn
        ? { classId: localOwn.classId, className: localOwn.name, teacherId: localOwn.teacherId }
        : null;

    if (!targetClass) {
      return { ok: false, message: 'Gabung kelas terlebih dahulu di menu Kelas.' };
    }

    const submissionId = sanitizeId(`sub_${Date.now()}_${Math.floor(Math.random() * 999)}`);
    const studentId = user?.uid || 'local_learner';
    const studentName = (user?.displayName || 'Santri iqra+').slice(0, 100);
    const item: RecitationSubmissionItem = {
      submissionId,
      classId: targetClass.classId,
      className: targetClass.className,
      teacherId: targetClass.teacherId,
      studentId,
      studentName,
      surahNumber: Math.min(114, Math.max(1, Math.round(input.surahNumber))),
      ayahNumber: Math.min(286, Math.max(1, Math.round(input.ayahNumber))),
      surahName: input.surahName.slice(0, 80),
      source: input.source,
      flagCount: Math.max(0, Math.min(500, Math.round(input.flagCount))),
      durationSec: Math.max(0, Math.min(3600, Math.round(input.durationSec))),
      status: 'pending',
      ...(input.studentNote?.trim() ? { studentNote: input.studentNote.trim().slice(0, 300) } : {}),
      dateKey: todayKey(),
    };

    setMySubmissions((prev) => [item, ...prev]);
    if (targetClass.teacherId === studentId) {
      setTeacherSubmissions((prev) => [item, ...prev]);
    }

    if (user?.emailVerified) {
      try {
        await setDoc(doc(db, 'recitationSubmissions', submissionId), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Submission sync pending:', err);
      }
    }

    showToast(`Setoran QS. ${item.surahName}:${item.ayahNumber} dikirim ke antrean guru.`);
    return { ok: true, message: `Terkirim ke kelas "${targetClass.className}".` };
  };

  const reviewRecitationSubmission = async (
    submissionId: string,
    reviewTag: 'mumtaz' | 'jayyid' | 'ulang',
    teacherNote: string
  ) => {
    const cleanNote = teacherNote.trim().slice(0, 500);
    const applyPatch = (arr: RecitationSubmissionItem[]) =>
      arr.map((s) =>
        s.submissionId === submissionId
          ? { ...s, status: 'reviewed' as const, reviewTag, teacherNote: cleanNote }
          : s
      );
    setTeacherSubmissions(applyPatch);
    setMySubmissions(applyPatch);
    setParentSubmissions(applyPatch);

    if (user?.emailVerified) {
      try {
        await updateDoc(doc(db, 'recitationSubmissions', submissionId), {
          status: 'reviewed',
          reviewTag,
          teacherNote: cleanNote,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Review update pending:', err);
      }
    }
    showToast('Catatan koreksi guru tersimpan.');
  };

  const deleteRecitationSubmission = async (submissionId: string) => {
    const strip = (arr: RecitationSubmissionItem[]) => arr.filter((s) => s.submissionId !== submissionId);
    setTeacherSubmissions(strip);
    setMySubmissions(strip);
    setParentSubmissions(strip);
    if (user?.emailVerified) {
      try {
        await deleteDoc(doc(db, 'recitationSubmissions', submissionId));
      } catch (err) {
        console.warn('Delete submission pending:', err);
      }
    }
    showToast('Data setoran dihapus.');
  };

  const setDailyPageTarget = (pages: number) => {
    const clamped = Math.min(20, Math.max(0.5, Math.round(pages * 2) / 2));
    setDailyPageTargetState(clamped);
    localStorage.setItem('iqraplus_daily_target_v1', String(clamped));
  };

  const setReminderConfig = (enabled: boolean, time: string) => {
    const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : '05:30';
    setReminderEnabledState(enabled);
    setReminderTimeState(safeTime);
    localStorage.setItem('iqraplus_reminder_enabled_v1', enabled ? 'true' : 'false');
    localStorage.setItem('iqraplus_reminder_time_v1', safeTime);
  };

  const today = todayKey();
  const todayPagesRead = tadarusLogs
    .filter((l) => l.dateKey === today)
    .reduce((sum, l) => sum + l.pagesRead, 0);

  const weeklySummary: WeeklyDayBucket[] = (() => {
    const locale = language === 'ar' ? 'ar-SA' : language === 'en' ? 'en-US' : 'id-ID';
    const buckets: WeeklyDayBucket[] = [];
    for (let i = -6; i <= 0; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(locale, { weekday: 'short' });
      const pages = tadarusLogs
        .filter((l) => l.dateKey === key)
        .reduce((acc, l) => acc + l.pagesRead, 0);
      const submissions = mySubmissions.filter((s) => s.dateKey === key).length;
      buckets.push({ dateKey: key, label, pages, submissions });
    }
    return buckets;
  })();

  return (
    <AppContext.Provider
      value={{
        view,
        setView,
        ibadahTool,
        setIbadahTool,
        activeSurah,
        setActiveSurah,
        darkMode,
        toggleDarkMode,
        language,
        setLanguage,
        city,
        setCity,
        prayerSchedule,
        authReady,
        user,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserVerification,
        signOutUser,
        xp,
        streakDays,
        hearts,
        lastReadSurah,
        lastReadAyah,
        subscriptionTier,
        isPro: entitlement ? entitlement.proAccess : subscriptionTier === 'pro',
        adminProAccess: entitlement?.adminProAccess === true,
        proAccessSource: entitlement?.proAccessSource ?? null,
        refreshEntitlement,
        addXp,
        loseHeart,
        refillHearts,
        saveLastRead,
        talimProgress,
        saveTalimProgress,
        tadarusLogs,
        addTadarusLog,
        tahsinLogs,
        addTahsinLog,
        khatamPlan,
        saveKhatamPlan,
        tahfidzItems,
        addTahfidzItem,
        reviewTahfidzItem,
        deleteTahfidzItem,
        ustadzThreads,
        saveUstadzThread,
        deleteUstadzThread,
        bookmarks,
        toggleBookmark,
        updateBookmarkMeta,
        deleteBookmark,
        journals,
        saveJournal,
        deleteJournal,
        qadhaLogs,
        saveQadhaLog,
        deleteQadhaLog,
        umrohChecked,
        toggleUmrohCheck,
        saveTasbihLog,
        saveQuizScore,
        leaderboard,
        activeRole,
        setActiveRole,
        placementLevel,
        applyPlacementLevel,
        organizations,
        createOrganization,
        myClasses,
        joinedClasses,
        teacherClassMembers,
        createClassroom,
        regenerateClassToken,
        joinClassByToken,
        removeClassMember,
        mySubmissions,
        teacherSubmissions,
        parentSubmissions,
        submitRecitationForReview,
        reviewRecitationSubmission,
        deleteRecitationSubmission,
        dailyPageTarget,
        setDailyPageTarget,
        reminderEnabled,
        reminderTime,
        setReminderConfig,
        todayPagesRead,
        weeklySummary,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider');
  return ctx;
}
