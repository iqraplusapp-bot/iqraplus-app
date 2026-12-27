/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BookOpen, Compass, Feather, GraduationCap, Headphones, Home, Layers, Settings } from 'lucide-react';
import { AppProvider, useApp, type AppView } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HomeView } from './components/HomeView';
import { TalimView } from './components/TalimView';
import { TadarusView } from './components/TadarusView';
import { TahfidzView } from './components/TahfidzView';
import { TafhimView } from './components/TafhimView';
import { TadabburView } from './components/TadabburView';
import { IbadahView } from './components/IbadahView';
import { SettingsView } from './components/SettingsView';

const DESKTOP_NAV: { id: AppView; label: string }[] = [
  { id: 'talim', label: "Ta'lim" },
  { id: 'tadarus', label: 'Tadarus' },
  { id: 'tahfidz', label: 'Tahfidz' },
  { id: 'tafhim', label: 'Tafhim' },
  { id: 'tadabbur', label: 'Tadabbur' },
];

const MOBILE_NAV: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'talim', label: "Ta'lim", icon: GraduationCap },
  { id: 'tadarus', label: 'Tadarus', icon: Headphones },
  { id: 'tafhim', label: 'Tafhim', icon: BookOpen },
  { id: 'ibadah', label: 'Ibadah', icon: Compass },
];

const AppShell: React.FC = () => {
  const { view, setView, user, signInWithGoogle, toast } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#DCE3DD] dark:border-[#24302A] bg-[#F7F8F6]/90 dark:bg-[#0D1210]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            onClick={() => setView('home')}
            className="text-xl font-bold tracking-tight text-[#0F5132] dark:text-[#7BC49A] whitespace-nowrap shrink-0"
          >
            iqra+
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {DESKTOP_NAV.map((item) => (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  view === item.id
                    ? 'border-[#0F5132] text-[#0F5132] dark:border-[#7BC49A] dark:text-[#7BC49A]'
                    : 'border-transparent text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => (user ? setView('settings') : signInWithGoogle())}
              className="px-4 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Akun' : 'Masuk'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-7 pb-24 md:pb-12">
        {view === 'home' && <HomeView />}
        {view === 'talim' && <TalimView />}
        {view === 'tadarus' && <TadarusView />}
        {view === 'tahfidz' && <TahfidzView />}
        {view === 'tafhim' && <TafhimView />}
        {view === 'tadabbur' && <TadabburView />}
        {view === 'ibadah' && <IbadahView />}
        {view === 'settings' && <SettingsView />}
      </main>

      {/* Quiet Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#DCE3DD] dark:border-[#24302A] py-6">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-6 text-xs text-[#5E6E66] dark:text-[#8FA097]">
          <span>iqra+ · Gratis tanpa iklan · Tersedia offline</span>
          <div className="flex items-center gap-5">
            <button onClick={() => setView('ibadah')} className="hover:text-[#17211C] dark:hover:text-white inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" /> Ibadah
            </button>
            <button onClick={() => setView('tahfidz')} className="hover:text-[#17211C] dark:hover:text-white inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" /> Tahfidz
            </button>
            <button onClick={() => setView('tadabbur')} className="hover:text-[#17211C] dark:hover:text-white inline-flex items-center gap-1">
              <Feather className="w-3.5 h-3.5" /> Tadabbur
            </button>
            <button onClick={() => setView('settings')} className="hover:text-[#17211C] dark:hover:text-white inline-flex items-center gap-1">
              <Settings className="w-3.5 h-3.5" /> Pengaturan
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation (compact 56px height -> respects 15% cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md border-t border-[#DCE3DD] dark:border-[#24302A] grid grid-cols-5 items-center">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`flex flex-col items-center justify-center h-full transition-colors ${
                active ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-[#5E6E66] dark:text-[#8FA097]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5 leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 right-4 z-50 rounded-lg bg-[#17211C] dark:bg-[#E8F1EC] text-white dark:text-[#0F5132] px-4 py-2.5 text-xs font-medium shadow-lg"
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
