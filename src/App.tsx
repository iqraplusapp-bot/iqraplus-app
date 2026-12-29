/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  Search,
  Compass,
  Feather,
  GraduationCap,
  Headphones,
  HeartHandshake,
  Home,
  Layers,
  Menu,
  MessageSquareText,
  Moon,
  Plane,
  ScrollText,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  User,
  UserCheck,
  Users,
  X,
  Clock,
  Fingerprint,
} from 'lucide-react';
import { AppProvider, useApp, type AccountRole, type AppView, type IbadahTool } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HomeView } from './components/HomeView';
import { FloatingUstadzChat } from './components/FloatingUstadzChat';
import { AuthModal } from './components/AuthModal';
import { QuranSearchModal } from './components/QuranSearchModal';
import { prefetchTajweedModel } from './lib/tajweedFormer';
import { useReminderScheduler } from './hooks/useReminderScheduler';

const TalimView = lazy(() => import('./components/TalimView').then((m) => ({ default: m.TalimView })));
const TadarusView = lazy(() => import('./components/TadarusView').then((m) => ({ default: m.TadarusView })));
const TahfidzView = lazy(() => import('./components/TahfidzView').then((m) => ({ default: m.TahfidzView })));
const TafhimView = lazy(() => import('./components/TafhimView').then((m) => ({ default: m.TafhimView })));
const TadabburView = lazy(() => import('./components/TadabburView').then((m) => ({ default: m.TadabburView })));
const UstadzView = lazy(() => import('./components/UstadzView').then((m) => ({ default: m.UstadzView })));
const KelasView = lazy(() => import('./components/KelasView').then((m) => ({ default: m.KelasView })));
const IbadahView = lazy(() => import('./components/IbadahView').then((m) => ({ default: m.IbadahView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const TajweedFormerPanel = lazy(() =>
  import('./components/TajweedFormerPanel').then((m) => ({ default: m.TajweedFormerPanel }))
);
import { getHijriDisplay } from './lib/prayerTimes';
import { LANGUAGE_OPTIONS, STRINGS } from './lib/i18n';

interface NavEntry {
  key: string;
  label: string;
  view: AppView;
  tool?: IbadahTool;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}

const AppShell: React.FC = () => {
  const {
    view,
    setView,
    ibadahTool,
    setIbadahTool,
    user,
    openAuthModal,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    toast,
    city,
    prayerSchedule,
    reminderEnabled,
    reminderTime,
    dailyPageTarget,
    showToast,
    xp,
    activeRole,
    setActiveRole,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchModalTab, setSearchModalTab] = useState<'search' | 'bookmarks'>('search');
  const roleMenuRef = useRef<HTMLDivElement | null>(null);

  useReminderScheduler({
    language,
    reminderEnabled,
    reminderTime,
    dailyPageTarget,
    prayerSchedule,
    cityName: city.name,
    showToast,
  });

  const t = STRINGS[language];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRoleMenuOpen(false);
        setSearchModalOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalTab('search');
        setSearchModalOpen(true);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    prefetchTajweedModel();
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const isQuranLabSampleQuery =
    typeof window !== 'undefined' && window.location.search.includes('quranlab-sample');

  const roleOptions: {
    id: AccountRole;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    { id: 'santri', label: t.roleLabels.santri, icon: GraduationCap, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300' },
    { id: 'guru', label: t.roleLabels.guru, icon: Users, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' },
    { id: 'institusi', label: t.roleLabels.institusi, icon: Building2, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300' },
    { id: 'orangtua', label: t.roleLabels.orangtua, icon: UserCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300' },
  ];
  const currentRoleMeta = roleOptions.find((r) => r.id === activeRole) ?? roleOptions[0];
  const CurrentRoleIcon = currentRoleMeta.icon;

  const coreLinks: NavEntry[] = [
    { key: 'talim', label: t.pillars.talim.title, view: 'talim', icon: GraduationCap, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    { key: 'tadarus', label: t.pillars.tadarus.title, view: 'tadarus', icon: Headphones, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { key: 'tahfidz', label: t.pillars.tahfidz.title, view: 'tahfidz', icon: Layers, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { key: 'tafhim', label: t.pillars.tafhim.title, view: 'tafhim', icon: BookOpen, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    { key: 'tadabbur', label: t.pillars.tadabbur.title, view: 'tadabbur', icon: Feather, tint: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
    { key: 'ustadz', label: t.pillars.ustadz.title, view: 'ustadz', icon: MessageSquareText, tint: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  ];

  const ibadahLinks: NavEntry[] = [
    { key: 'jadwal', label: t.ibadahLabels.jadwalFull, view: 'ibadah', tool: 'jadwal', icon: Clock, tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
    { key: 'kiblat', label: t.ibadahLabels.kiblatFull, view: 'ibadah', tool: 'kiblat', icon: Compass, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    { key: 'sholat', label: t.ibadahLabels.sholatFull, view: 'ibadah', tool: 'sholat', icon: HeartHandshake, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { key: 'doa', label: t.ibadahLabels.doaFull, view: 'ibadah', tool: 'doa', icon: ScrollText, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    { key: 'dzikir', label: t.ibadahLabels.dzikirFull, view: 'ibadah', tool: 'dzikir', icon: Fingerprint, tint: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300' },
    { key: 'hadits', label: t.ibadahLabels.haditsFull, view: 'ibadah', tool: 'hadits', icon: Trophy, tint: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' },
    { key: 'ramadhan', label: t.ibadahLabels.ramadhanFull, view: 'ibadah', tool: 'ramadhan', icon: Calendar, tint: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { key: 'umroh', label: t.ibadahLabels.umrohFull, view: 'ibadah', tool: 'umroh', icon: Plane, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { key: 'jenazah', label: t.ibadahLabels.jenazahFull, view: 'ibadah', tool: 'jenazah', icon: Sparkles, tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  ];

  const navigate = (entry: NavEntry) => {
    setView(entry.view);
    if (entry.tool) setIbadahTool(entry.tool);
    setDrawerOpen(false);
  };

  const isActive = (entry: NavEntry) => {
    if (entry.tool) return view === 'ibadah' && ibadahTool === entry.tool;
    return view === entry.view;
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#FCFDFC] dark:bg-[#111714]">
      {/* Brand Lockup with Official App Icon */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3E9E4] dark:border-[#212C27] shrink-0">
        <button
          onClick={() => {
            setView('home');
            setDrawerOpen(false);
          }}
          className="flex items-center gap-2.5 text-start"
        >
          <img
            src="/icon.svg"
            alt="iqra+"
            className="w-8 h-8 rounded-xl shadow-xs shrink-0"
          />
          <span className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-[#0F5132] dark:text-[#7BC49A]">iqra+</span>
            <span className="block text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{t.brandSub}</span>
          </span>
        </button>
        <button
          onClick={() => setDrawerOpen(false)}
          aria-label={t.closeMenu}
          className="lg:hidden p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="space-y-0.5">
          <button
            onClick={() => {
              setView('home');
              setDrawerOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
              view === 'home'
                ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                : 'text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <span className="w-8 h-8 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] flex items-center justify-center shrink-0">
              <Home className="w-4 h-4" />
            </span>
            <span className="truncate">{t.home}</span>
          </button>

          <button
            onClick={() => {
              setView('kelas');
              setDrawerOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
              view === 'kelas'
                ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                : 'text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${currentRoleMeta.tint}`}>
              <CurrentRoleIcon className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1 text-start">
              <span className="block truncate">{t.kelasNavLabel}</span>
              <span className="block text-[10px] font-normal text-[#5E6E66] dark:text-[#8FA097] truncate">
                {currentRoleMeta.label}
              </span>
            </span>
          </button>
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-[#6A7A72] dark:text-[#7E9086]">
            {t.coreSection}
          </p>
          <div className="space-y-0.5">
            {coreLinks.map((entry) => {
              const Icon = entry.icon;
              const active = isActive(entry);
              return (
                <button
                  key={entry.key}
                  onClick={() => navigate(entry)}
                  className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                      : 'text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${entry.tint}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{entry.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-[#6A7A72] dark:text-[#7E9086]">
            {t.ibadahSection}
          </p>
          <div className="space-y-0.5">
            {ibadahLinks.map((entry) => {
              const Icon = entry.icon;
              const active = isActive(entry);
              return (
                <button
                  key={entry.key}
                  onClick={() => navigate(entry)}
                  className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                      : 'text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${entry.tint}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{entry.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Side Deck Footer */}
      <div className="p-3 border-t border-[#E3E9E4] dark:border-[#212C27] space-y-2.5 shrink-0">
        {/* Language quick switch inside side deck */}
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]"
          role="group"
          aria-label={t.languageLabel}
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              onClick={() => setLanguage(opt.code)}
              className={`py-1 rounded-md text-[11px] font-semibold transition-colors ${
                language === opt.code
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
              }`}
            >
              {opt.short}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setView('settings');
              setDrawerOpen(false);
            }}
            className={`flex-1 inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              view === 'settings'
                ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>{t.settings}</span>
          </button>
          <button
            onClick={toggleDarkMode}
            aria-label={t.toggleTheme}
            title={darkMode ? t.lightMode : t.darkMode}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
        <div className="px-1">
          <PWAInstallButton compact />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F3] dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE]">
      {/* Persistent Desktop Side Deck (RTL-aware with start-0) */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 fixed inset-y-0 start-0 z-30 border-e border-[#E3E9E4] dark:border-[#212C27]">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Side Deck Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl border-e border-[#E3E9E4] dark:border-[#212C27]">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area (RTL-aware with lg:ps-60) */}
      <div className="flex-1 flex flex-col min-w-0 lg:ps-60">
        {/* Compact Top Dashboard Bar */}
        <header className="sticky top-0 z-20 h-14 border-b border-[#E3E9E4] dark:border-[#212C27] bg-[#F4F6F3]/90 dark:bg-[#0D1210]/90 backdrop-blur-md">
          <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setDrawerOpen(true)}
                aria-label={t.openMenu}
                className="lg:hidden p-2 -ms-2 rounded-lg text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                onClick={() => setView('home')}
                className="lg:hidden inline-flex items-center gap-2 shrink-0"
              >
                <img src="/icon.svg" alt="iqra+" className="w-7 h-7 rounded-lg" />
                <span className="text-base font-bold tracking-tight text-[#0F5132] dark:text-[#7BC49A] whitespace-nowrap">
                  iqra+
                </span>
              </button>
              <div className="hidden lg:flex items-center gap-2.5 text-sm min-w-0">
                <span className="font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                  {t.viewTitles[view]}
                </span>
                <span className="text-[#9BA8A1]" aria-hidden="true">·</span>
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] whitespace-nowrap">
                  {getHijriDisplay()} · {city.name}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Quick Global Quran Search & Bookmarks */}
              <button
                onClick={() => {
                  setSearchModalTab('search');
                  setSearchModalOpen(true);
                }}
                aria-label={language === 'en' ? 'Search Quran' : language === 'ar' ? 'البحث في القرآن' : 'Cari Al-Qur\'an'}
                title={language === 'en' ? 'Search Quran (Ctrl+K)' : language === 'ar' ? 'البحث في القرآن (Ctrl+K)' : 'Cari Al-Qur\'an (Ctrl+K)'}
                className="inline-flex items-center gap-2 h-8 px-2 sm:px-3 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white/85 dark:bg-[#131A17] text-xs text-[#5E6E66] dark:text-[#9FB0A7] hover:border-[#0F5132]/40 hover:text-[#0F5132] dark:hover:text-[#7BC49A] transition-colors shrink-0"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">
                  {language === 'en' ? 'Search Quran…' : language === 'ar' ? 'ابحث في القرآن…' : 'Cari ayat…'}
                </span>
                <kbd className="hidden xl:inline text-[10px] font-mono px-1 py-0.5 rounded bg-[#EEF2EE] dark:bg-[#1E2823] text-[#5E6E66] dark:text-[#8FA097]">
                  ⌘K
                </kbd>
              </button>

              <button
                onClick={() => {
                  setSearchModalTab('bookmarks');
                  setSearchModalOpen(true);
                }}
                aria-label={language === 'en' ? 'Bookmark folders' : language === 'ar' ? 'مجلدات العلامات' : 'Folder penanda'}
                title={language === 'en' ? 'Bookmark folders' : language === 'ar' ? 'مجلدات العلامات' : 'Folder penanda'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white/80 dark:bg-[#131A17] text-[#314038] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <Bookmark className="w-4 h-4" />
              </button>

              {/* Language Switcher: ID / EN / ع */}
              <div
                className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white/80 dark:bg-[#131A17]"
                role="group"
                aria-label={t.languageLabel}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    onClick={() => setLanguage(opt.code)}
                    title={opt.label}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold leading-none transition-colors ${
                      language === opt.code
                        ? 'bg-[#0F5132] text-white'
                        : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {opt.short}
                  </button>
                ))}
              </div>

              {/* Header Install App (PWA) Button */}
              <PWAInstallButton headerMode />

              {/* Visible Light / Dark Mode Toggle */}
              <button
                onClick={toggleDarkMode}
                aria-label={t.toggleTheme}
                title={darkMode ? t.lightMode : t.darkMode}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white/80 dark:bg-[#131A17] text-[#314038] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              <span className="hidden xl:inline text-xs font-mono tabular-nums text-[#4F5E56] dark:text-[#9FB0A7] px-1">
                {xp} XP
              </span>

              {/* Switchable Multi-Tenant Role Account Dropdown */}
              <div ref={roleMenuRef} className="relative">
                <button
                  onClick={() => setRoleMenuOpen((o) => !o)}
                  aria-expanded={roleMenuOpen}
                  aria-haspopup="menu"
                  title={t.switchRoleLabel}
                  className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-2.5 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white/90 dark:bg-[#131A17] text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  <CurrentRoleIcon className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                  <span className="hidden md:inline max-w-[96px] truncate">{currentRoleMeta.label}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-[#5E6E66] transition-transform ${roleMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {roleMenuOpen && (
                  <div
                    role="menu"
                    className="absolute end-0 mt-2 w-60 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-xl p-1.5 z-50"
                  >
                    <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6A7A72] dark:text-[#8FA097]">
                      {t.switchRoleLabel}
                    </p>
                    <div className="space-y-0.5">
                      {roleOptions.map((opt) => {
                        const Icon = opt.icon;
                        const active = activeRole === opt.id;
                        return (
                          <button
                            key={opt.id}
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => {
                              setActiveRole(opt.id);
                              setRoleMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                                : 'text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${opt.tint}`}>
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="flex-1 text-start truncate">{opt.label}</span>
                            {active && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0F5132] dark:bg-[#7BC49A] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-[#E3E9E4] dark:border-[#212C27]">
                      <button
                        role="menuitem"
                        onClick={() => {
                          setView('kelas');
                          setRoleMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#E8F1EC]/70 dark:hover:bg-[#173024]/70 transition-colors"
                      >
                        <span>{t.kelasNavLabel}</span>
                        <span>{language === 'ar' ? '←' : '→'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => (user ? setView('settings') : openAuthModal('signin'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" />
                <span>{user ? (user.displayName?.split(' ')[0] || t.account) : t.login}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-12">
          <Suspense
            fallback={
              <div className="space-y-4 animate-pulse" aria-busy="true">
                <div className="h-8 w-56 rounded-xl bg-[#E3E9E4] dark:bg-[#1E2823]" />
                <div className="h-44 rounded-3xl bg-[#E9EEEA] dark:bg-[#161F1B]" />
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="h-32 rounded-3xl bg-[#E9EEEA] dark:bg-[#161F1B]" />
                  <div className="h-32 rounded-3xl bg-[#E9EEEA] dark:bg-[#161F1B]" />
                </div>
              </div>
            }
          >
            {isQuranLabSampleQuery && (
              <div className="mb-6">
                <TajweedFormerPanel surahNumber={1} ayahNumber={1} autoRunSample />
              </div>
            )}
            {view === 'home' && <HomeView />}
            {view === 'talim' && <TalimView />}
            {view === 'tadarus' && <TadarusView />}
            {view === 'tahfidz' && <TahfidzView />}
            {view === 'tafhim' && <TafhimView />}
            {view === 'tadabbur' && <TadabburView />}
            {view === 'ustadz' && <UstadzView />}
            {view === 'kelas' && <KelasView />}
            {view === 'ibadah' && <IbadahView />}
            {view === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {/* Compact Mobile Thumb Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-[#FCFDFC]/95 dark:bg-[#111714]/95 backdrop-blur-md border-t border-[#E3E9E4] dark:border-[#212C27] grid grid-cols-5 items-center">
        {[
          { label: t.home, view: 'home' as AppView, icon: Home },
          { label: t.pillars.tadarus.title, view: 'tadarus' as AppView, icon: Headphones },
          { label: t.pillars.tahfidz.title, view: 'tahfidz' as AppView, icon: Layers },
          { label: t.pillars.tafhim.title, view: 'tafhim' as AppView, icon: BookOpen },
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.view;
          return (
            <button
              key={item.view}
              onClick={() => setView(item.view)}
              className={`flex flex-col items-center justify-center h-full transition-colors ${
                active ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-[#5E6E66] dark:text-[#8FA097]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5 leading-none">{item.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setDrawerOpen(true)}
          className={`flex flex-col items-center justify-center h-full transition-colors ${
            drawerOpen ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-[#5E6E66] dark:text-[#8FA097]'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5 leading-none">{t.menu}</span>
        </button>
      </nav>

      {/* Floating Tanya Ustadz Chat with Tooltip on All Pages */}
      <FloatingUstadzChat />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Global Quran Search & Bookmark Folders Modal */}
      <QuranSearchModal
        open={searchModalOpen}
        initialTab={searchModalTab}
        onClose={() => setSearchModalOpen(false)}
      />

      {/* Sign In / Sign Up Modal */}
      <AuthModal />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 end-4 z-50 rounded-lg bg-[#17211C] dark:bg-[#E8F1EC] text-white dark:text-[#0F5132] px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
