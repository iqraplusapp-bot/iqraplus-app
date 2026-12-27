import React from 'react';
import { LogOut, Moon, Sun, User } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CITIES } from '../lib/prayerTimes';
import { LANGUAGE_OPTIONS, STRINGS } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const { user, signInWithGoogle, signOutUser, darkMode, toggleDarkMode, language, setLanguage, city, setCity } = useApp();
  const s = STRINGS[language].settingsView;
  const t = STRINGS[language];

  return (
    <div className="max-w-2xl space-y-6 pb-10">
      <div className="flex items-center gap-4">
        <img
          src="/icon.svg"
          alt="iqra+"
          className="w-12 h-12 rounded-2xl shadow-sm shrink-0"
        />
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">{s.eyebrow}</p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {s.heading}
          </h1>
        </div>
      </div>

      {/* Account */}
      <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{s.syncTitle}</h2>
        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#E8F1EC] dark:bg-[#173024] flex items-center justify-center text-[#0F5132] dark:text-[#7BC49A]">
                <User className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">{user.displayName || s.defaultUser}</p>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{user.email}</p>
              </div>
            </div>
            <button
              onClick={signOutUser}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              <LogOut className="w-4 h-4" />
              <span>{s.signOut}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{s.syncDesc}</p>
            <button
              onClick={signInWithGoogle}
              className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
            >
              {s.signInGoogle}
            </button>
          </div>
        )}
      </section>

      {/* Appearance & Language */}
      <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
        <div className="pb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{s.themeTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.themeDesc}</p>
          </div>
          <button
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#0F5132]" />}
            <span>{darkMode ? t.lightMode : t.darkMode}</span>
          </button>
        </div>

        <div className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{s.langTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.langDesc}</p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                onClick={() => setLanguage(opt.code)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  language === opt.code
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-sm'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{s.cityTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.cityDesc}</p>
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
              <option key={c.name} value={c.name}>
                {c.name} ({c.country})
              </option>
            ))}
          </select>
        </div>

        <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{s.pwaTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.pwaDesc}</p>
          </div>
          <PWAInstallButton compact />
        </div>
      </section>
    </div>
  );
};
