import React from 'react';
import { LogOut, Moon, Sun, User } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CITIES } from '../lib/prayerTimes';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const { user, signInWithGoogle, signOutUser, darkMode, toggleDarkMode, language, setLanguage, city, setCity } = useApp();

  return (
    <div className="max-w-2xl space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">Pengaturan</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
          Akun &amp; Preferensi iqra+
        </h1>
      </div>

      {/* Account */}
      <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">Sinkronisasi Akun</h2>
        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#E8F1EC] dark:bg-[#173024] flex items-center justify-center text-[#0F5132] dark:text-[#7BC49A]">
                <User className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">{user.displayName || 'Pengguna iqra+'}</p>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{user.email}</p>
              </div>
            </div>
            <button
              onClick={signOutUser}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
              Masuk dengan Google untuk menyinkronkan progres Ta&apos;lim, setoran Tadarus, jadwal Tahfidz, dan jurnal Tadabbur secara real-time di Firestore.
            </p>
            <button
              onClick={signInWithGoogle}
              className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
            >
              Masuk dengan Google
            </button>
          </div>
        )}
      </section>

      {/* Appearance & Language */}
      <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
        <div className="pb-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Tema Tampilan</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Pilih mode terang atau gelap yang nyaman di mata.</p>
          </div>
          <button
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Terang' : 'Gelap'}</span>
          </button>
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Bahasa Antarmuka</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Dukungan istilah Bahasa Indonesia &amp; Bahasa Melayu.</p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            <button
              onClick={() => setLanguage('id')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${language === 'id' ? 'bg-white dark:bg-[#0D1210] shadow-sm' : 'text-[#4F5E56]'}`}
            >
              Indonesia
            </button>
            <button
              onClick={() => setLanguage('ms')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${language === 'ms' ? 'bg-white dark:bg-[#0D1210] shadow-sm' : 'text-[#4F5E56]'}`}
            >
              Melayu
            </button>
          </div>
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Kota Jadwal Sholat</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Digunakan untuk waktu sholat &amp; arah kiblat.</p>
          </div>
          <select
            value={city.name}
            onChange={(e) => {
              const found = CITIES.find((c) => c.name === e.target.value);
              if (found) setCity(found);
            }}
            className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
          >
            {CITIES.map((c) => (
              <option key={c.name} value={c.name}>{c.name} ({c.country})</option>
            ))}
          </select>
        </div>

        <div className="pt-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Aplikasi Offline (PWA)</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Pasang iqra+ ke layar utama perangkat Anda.</p>
          </div>
          <PWAInstallButton compact />
        </div>
      </section>
    </div>
  );
};
