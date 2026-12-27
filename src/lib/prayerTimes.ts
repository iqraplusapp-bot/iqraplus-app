export interface CityPreset {
  name: string;
  country: 'ID' | 'MY' | 'SG' | 'SA';
  lat: number;
  lng: number;
  timezone: string;
  method: number; // Aladhan method
}

export const CITIES: CityPreset[] = [
  { name: 'Jakarta', country: 'ID', lat: -6.2088, lng: 106.8456, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Bandung', country: 'ID', lat: -6.9175, lng: 107.6191, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Surabaya', country: 'ID', lat: -7.2575, lng: 112.7521, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Yogyakarta', country: 'ID', lat: -7.7956, lng: 110.3695, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Medan', country: 'ID', lat: 3.5952, lng: 98.6722, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Makassar', country: 'ID', lat: -5.1477, lng: 119.4327, timezone: 'Asia/Makassar', method: 20 },
  { name: 'Banda Aceh', country: 'ID', lat: 5.5483, lng: 95.3238, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Semarang', country: 'ID', lat: -6.9667, lng: 110.4167, timezone: 'Asia/Jakarta', method: 20 },
  { name: 'Kuala Lumpur', country: 'MY', lat: 3.139, lng: 101.6869, timezone: 'Asia/Kuala_Lumpur', method: 17 },
  { name: 'Putrajaya', country: 'MY', lat: 2.9264, lng: 101.6964, timezone: 'Asia/Kuala_Lumpur', method: 17 },
  { name: 'Singapura', country: 'SG', lat: 1.3521, lng: 103.8198, timezone: 'Asia/Singapore', method: 11 },
  { name: 'Makkah', country: 'SA', lat: 21.4225, lng: 39.8262, timezone: 'Asia/Riyadh', method: 4 },
  { name: 'Madinah', country: 'SA', lat: 24.4672, lng: 39.6112, timezone: 'Asia/Riyadh', method: 4 },
];

export interface PrayerSchedule {
  Imsak: string;
  Subuh: string;
  Terbit: string;
  Dzuhur: string;
  Ashar: string;
  Maghrib: string;
  Isya: string;
  hijriDate: string;
  gregorianDate: string;
  source: 'online' | 'offline';
}

const DEFAULT_FALLBACK_SCHEDULE: PrayerSchedule = {
  Imsak: '04:18',
  Subuh: '04:28',
  Terbit: '05:45',
  Dzuhur: '11:55',
  Ashar: '15:18',
  Maghrib: '18:02',
  Isya: '19:15',
  hijriDate: 'Kalender Hijriyah',
  gregorianDate: new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  source: 'offline',
};

export async function fetchPrayerTimes(lat: number, lng: number, method = 20): Promise<PrayerSchedule> {
  const todayKey = new Date().toISOString().slice(0, 10);
  const cacheKey = `iqraplus_prayer_${todayKey}_${lat.toFixed(2)}_${lng.toFixed(2)}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached) as PrayerSchedule;
  } catch {
    // ignore
  }

  try {
    const res = await fetch(`https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lng}&method=${method}`);
    if (res.ok) {
      const json = await res.json();
      const t = json?.data?.timings;
      const h = json?.data?.date?.hijri;
      if (t) {
        const clean = (s: string) => String(s).slice(0, 5);
        const schedule: PrayerSchedule = {
          Imsak: clean(t.Imsak),
          Subuh: clean(t.Fajr),
          Terbit: clean(t.Sunrise),
          Dzuhur: clean(t.Dhuhr),
          Ashar: clean(t.Asr),
          Maghrib: clean(t.Maghrib),
          Isya: clean(t.Isha),
          hijriDate: h ? `${h.day} ${h.month?.en ?? ''} ${h.year} H` : 'Hijriyah',
          gregorianDate: new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
          source: 'online',
        };
        try {
          localStorage.setItem(cacheKey, JSON.stringify(schedule));
        } catch {
          // ignore
        }
        return schedule;
      }
    }
  } catch {
    // fallback
  }

  return DEFAULT_FALLBACK_SCHEDULE;
}

const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;

export function calculateQiblaBearing(lat: number, lng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const φ1 = toRad(lat);
  const φ2 = toRad(KAABA_LAT);
  const Δλ = toRad(KAABA_LNG - lng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function calculateDistanceToKaabaKm(lat: number, lng: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(KAABA_LAT - lat);
  const dLng = toRad(KAABA_LNG - lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat)) * Math.cos(toRad(KAABA_LAT)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function getNextRamadhanCountdown(): { targetDate: string; daysRemaining: number } {
  // Estimated next 1 Ramadhan dates based on astronomical Umm al-Qura / Kemenag approximations
  const candidates = ['2027-02-08', '2028-01-28', '2029-01-16', '2030-01-06'];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  for (const c of candidates) {
    const dt = new Date(`${c}T00:00:00`);
    const diff = Math.ceil((dt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diff >= 0) {
      return { targetDate: dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), daysRemaining: diff };
    }
  }
  return { targetDate: '1 Ramadhan', daysRemaining: 0 };
}

export function getHijriDisplay(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString('id-ID');
  }
}

export function getNextPrayer(schedule: PrayerSchedule): { name: string; time: string; remainingText: string } {
  const entries = [
    { name: 'Subuh', time: schedule.Subuh },
    { name: 'Dzuhur', time: schedule.Dzuhur },
    { name: 'Ashar', time: schedule.Ashar },
    { name: 'Maghrib', time: schedule.Maghrib },
    { name: 'Isya', time: schedule.Isya },
  ];
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  for (const e of entries) {
    const [hh, mm] = e.time.split(':').map(Number);
    const targetMins = (hh || 0) * 60 + (mm || 0);
    if (targetMins > nowMins) {
      const diff = targetMins - nowMins;
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return {
        name: e.name,
        time: e.time,
        remainingText: hrs > 0 ? `${hrs} j ${mins} m lagi` : `${mins} m lagi`,
      };
    }
  }

  const [hh, mm] = entries[0].time.split(':').map(Number);
  const diff = 24 * 60 - nowMins + (hh || 0) * 60 + (mm || 0);
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return { name: 'Subuh', time: entries[0].time, remainingText: `${hrs} j ${mins} m lagi` };
}
