import { useEffect, useState } from 'react';
import type { PrayerSchedule } from '../lib/prayerTimes';
import type { AppLanguage } from '../lib/i18n';

const PRAYER_ALERTS_KEY = 'iqraplus_prayer_alerts_v1';
const PRAYER_ALERTS_EVENT = 'iqraplus:prayer-alerts-changed';
const FIRED_LOG_KEY = 'iqraplus_notif_fired_v1';

export function getPrayerAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(PRAYER_ALERTS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setPrayerAlertsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PRAYER_ALERTS_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(PRAYER_ALERTS_EVENT, { detail: enabled }));
  } catch {
    // ignore storage errors
  }
}

export function usePrayerAlertsPref(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => getPrayerAlertsEnabled());

  useEffect(() => {
    const sync = () => setEnabled(getPrayerAlertsEnabled());
    window.addEventListener(PRAYER_ALERTS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PRAYER_ALERTS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = (next: boolean) => {
    setPrayerAlertsEnabled(next);
    setEnabled(next);
  };

  return [enabled, update];
}

function getFiredKeys(dateKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(FIRED_LOG_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== dateKey || !Array.isArray(parsed.keys)) return new Set();
    return new Set(parsed.keys);
  } catch {
    return new Set();
  }
}

function markFiredKey(dateKey: string, key: string): void {
  try {
    const set = getFiredKeys(dateKey);
    set.add(key);
    localStorage.setItem(FIRED_LOG_KEY, JSON.stringify({ date: dateKey, keys: Array.from(set) }));
  } catch {
    // ignore storage errors
  }
}

function parseMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const m = hhmm.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

function fireNotification(title: string, body: string, showToast: (msg: string) => void): void {
  showToast(`${title} — ${body}`);
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: '/icon.svg',
      });
    }
  } catch {
    // ignore browser notification restrictions in iframes
  }
}

const LABELS: Record<
  AppLanguage,
  {
    dailyTitle: string;
    dailyBody: (pages: number) => string;
    prayerTitle: (name: string) => string;
    prayerBody: (city: string, time: string) => string;
    names: Record<string, string>;
  }
> = {
  id: {
    dailyTitle: 'Pengingat Tadarus Harian',
    dailyBody: (pages) => `Waktunya melanjutkan target baca ${pages} halaman hari ini.`,
    prayerTitle: (name) => `Waktu Sholat ${name}`,
    prayerBody: (city, time) => `Telah masuk waktu sholat di ${city} (${time}).`,
    names: { Subuh: 'Subuh', Dzuhur: 'Dzuhur', Ashar: 'Ashar', Maghrib: 'Maghrib', Isya: 'Isya' },
  },
  en: {
    dailyTitle: 'Daily Reading Reminder',
    dailyBody: (pages) => `Time to continue your ${pages}-page reading goal today.`,
    prayerTitle: (name) => `${name} Prayer Time`,
    prayerBody: (city, time) => `It is now ${name} time in ${city} (${time}).`,
    names: { Subuh: 'Fajr', Dzuhur: 'Dhuhr', Ashar: 'Asr', Maghrib: 'Maghrib', Isya: 'Isha' },
  },
  ar: {
    dailyTitle: 'تذكير التلاوة اليومية',
    dailyBody: (pages) => `حان وقت متابعة وردك اليومي (${pages} صفحة).`,
    prayerTitle: (name) => `حان وقت صلاة ${name}`,
    prayerBody: (city, time) => `دخل وقت الصلاة في ${city} (${time}).`,
    names: { Subuh: 'الفجر', Dzuhur: 'الظهر', Ashar: 'العصر', Maghrib: 'المغرب', Isya: 'العشاء' },
  },
};

export function useReminderScheduler(params: {
  language: AppLanguage;
  reminderEnabled: boolean;
  reminderTime: string;
  dailyPageTarget: number;
  prayerSchedule: PrayerSchedule | null;
  cityName: string;
  showToast: (msg: string) => void;
}): void {
  const {
    language,
    reminderEnabled,
    reminderTime,
    dailyPageTarget,
    prayerSchedule,
    cityName,
    showToast,
  } = params;
  const [prayerAlerts] = usePrayerAlertsPref();

  useEffect(() => {
    if (!reminderEnabled && !prayerAlerts) return;

    const check = () => {
      const now = new Date();
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const fired = getFiredKeys(dateKey);
      const l = LABELS[language];

      // 1. Daily reading reminder (within exact minute or +1 min window)
      if (reminderEnabled) {
        const targetMin = parseMinutes(reminderTime);
        const key = `daily_${reminderTime}`;
        if (targetMin !== null && !fired.has(key) && nowMin >= targetMin && nowMin <= targetMin + 1) {
          markFiredKey(dateKey, key);
          fireNotification(l.dailyTitle, l.dailyBody(dailyPageTarget), showToast);
        }
      }

      // 2. Five daily prayer time alerts
      if (prayerAlerts && prayerSchedule) {
        const entries: [string, string][] = [
          ['Subuh', prayerSchedule.Subuh],
          ['Dzuhur', prayerSchedule.Dzuhur],
          ['Ashar', prayerSchedule.Ashar],
          ['Maghrib', prayerSchedule.Maghrib],
          ['Isya', prayerSchedule.Isya],
        ];
        for (const [id, timeStr] of entries) {
          const pMin = parseMinutes(timeStr);
          const key = `prayer_${id}_${timeStr}`;
          if (pMin !== null && !fired.has(key) && nowMin >= pMin && nowMin <= pMin + 1) {
            markFiredKey(dateKey, key);
            const displayName = l.names[id] ?? id;
            fireNotification(l.prayerTitle(displayName), l.prayerBody(cityName, timeStr), showToast);
          }
        }
      }
    };

    check();
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [language, reminderEnabled, reminderTime, dailyPageTarget, prayerAlerts, prayerSchedule, cityName, showToast]);
}
