import React, { useEffect, useMemo, useState } from 'react';
import { Copy, RotateCcw, CheckCircle2, Trash2, MapPin, Loader2 } from 'lucide-react';
import { useApp, type IbadahTool } from '../contexts/AppContext';
import {
  CITIES,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  getHijriDisplay,
  getNextRamadhanCountdown,
} from '../lib/prayerTimes';
import {
  DOA_CATEGORIES,
  DOA_LIST,
  DZIKIR_ITEMS,
  HADITH_QUIZ_BANK,
  JENAZAH_STAGES,
  PRAYER_GUIDES,
  THAWAF_LAP_PRAYERS,
  UMROH_ARABIC_PHRASES,
  UMROH_CHECKLIST,
  UMROH_PROHIBITIONS,
  UMROH_STEPS,
  UMROH_ZIARAH,
  type PrayerGuideStep,
} from '../data/worshipData';

const KAABA_HERO = '/src/assets/images/card_kaaba_horizon_1798388944837.jpg';

const TOOLS: { id: IbadahTool; label: string }[] = [
  { id: 'jadwal', label: 'Jadwal Sholat' },
  { id: 'kiblat', label: 'Arah Kiblat' },
  { id: 'sholat', label: 'Panduan Sholat' },
  { id: 'doa', label: 'Doa Harian' },
  { id: 'dzikir', label: 'Dzikir & Tasbih' },
  { id: 'hadits', label: 'Kuis Hadits' },
  { id: 'ramadhan', label: 'Ramadhan & Qadha' },
  { id: 'umroh', label: 'Panduan Umroh' },
  { id: 'jenazah', label: 'Jenazah' },
];

const PostureIcon: React.FC<{ posture: PrayerGuideStep['postureKey'] }> = ({ posture }) => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0 text-[#0F5132] dark:text-[#7BC49A]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    {posture === 'standing' && (
      <>
        <circle cx="32" cy="14" r="5" />
        <path d="M32 20v20M26 26l6 4 6-4M27 56l5-16 5 16" />
      </>
    )}
    {posture === 'takbir' && (
      <>
        <circle cx="32" cy="14" r="5" />
        <path d="M32 20v20M22 18l4 8h12l4-8M27 56l5-16 5 16" />
      </>
    )}
    {posture === 'ruku' && (
      <>
        <circle cx="48" cy="24" r="5" />
        <path d="M43 27H22v28M30 27v14l-6 1" />
      </>
    )}
    {posture === 'sujud' && (
      <>
        <circle cx="49" cy="46" r="4" />
        <path d="M12 52h42M16 52l8-16 14 4 8 10M40 52v-6" />
      </>
    )}
    {posture === 'sitting' && (
      <>
        <circle cx="28" cy="18" r="5" />
        <path d="M28 24v18h18M20 52h28M28 42l-8 10" />
      </>
    )}
    {posture === 'salam' && (
      <>
        <circle cx="32" cy="18" r="5" />
        <path d="M32 24v18h16M22 52h28M16 18h6M42 18h6" />
      </>
    )}
  </svg>
);

export const IbadahView: React.FC = () => {
  const {
    ibadahTool,
    setIbadahTool,
    city,
    setCity,
    prayerSchedule,
    qadhaLogs,
    saveQadhaLog,
    deleteQadhaLog,
    umrohChecked,
    toggleUmrohCheck,
    saveTasbihLog,
    saveQuizScore,
    leaderboard,
    language,
    showToast,
  } = useApp();

  // Live clocks
  const [clocks, setClocks] = useState({ makkah: '--:--', madinah: '--:--' });
  useEffect(() => {
    const tick = () => {
      try {
        const fmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        const t = fmt.format(new Date());
        setClocks({ makkah: t, madinah: t });
      } catch {
        setClocks({ makkah: '--:--', madinah: '--:--' });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Qibla sensor state
  const [heading, setHeading] = useState(0);
  const [sensorActive, setSensorActive] = useState(false);
  const qiblaBearing = calculateQiblaBearing(city.lat, city.lng);
  const kaabaKm = calculateDistanceToKaabaKm(city.lat, city.lng);

  useEffect(() => {
    if (!sensorActive) return;
    const handler = (e: DeviceOrientationEvent) => {
      const alpha = typeof e.alpha === 'number' ? e.alpha : 0;
      setHeading(alpha);
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [sensorActive]);

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      showToast('GPS tidak didukung di browser ini.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCity({
          name: 'Lokasi GPS',
          country: 'ID',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          method: 20,
        });
        showToast('Lokasi diperbarui dari GPS.');
      },
      () => showToast('Izin lokasi ditolak. Pilih kota secara manual.')
    );
  };

  // Prayer guide state
  const [selectedGuide, setSelectedGuide] = useState(PRAYER_GUIDES[0].id);

  // Doa state
  const [doaCat, setDoaCat] = useState('Semua');

  // Tasbih state
  const [tasbihIdx, setTasbihIdx] = useState(0);
  const [tasbihCount, setTasbihCount] = useState(0);
  const [tasbihTarget, setTasbihTarget] = useState(33);
  const activeDzikir = DZIKIR_ITEMS[tasbihIdx] ?? DZIKIR_ITEMS[0];

  // Hadith quiz state
  const [narratorFilter, setNarratorFilter] = useState('Semua');
  const quizQuestions = useMemo(
    () => (narratorFilter === 'Semua' ? HADITH_QUIZ_BANK : HADITH_QUIZ_BANK.filter((q) => q.narrator === narratorFilter)),
    [narratorFilter]
  );
  const [qIdx, setQIdx] = useState(0);
  const [qPicked, setQPicked] = useState<number | null>(null);
  const [qScore, setQScore] = useState(0);
  const [qDone, setQDone] = useState(false);
  const [hadithExplain, setHadithExplain] = useState<string | null>(null);
  const [hadithLoading, setHadithLoading] = useState(false);

  // Qadha state
  const [qadhaDate, setQadhaDate] = useState(new Date().toISOString().slice(0, 10));
  const [qadhaNote, setQadhaNote] = useState('');
  const ramadhan = getNextRamadhanCountdown();

  // Umroh counter state
  const [umrohTab, setUmrohTab] = useState<'manasik' | 'counter' | 'ziarah' | 'persiapan'>('manasik');
  const [thawafLap, setThawafLap] = useState(0);
  const [saiLap, setSaiLap] = useState(0);

  const askHadithExplain = async (hadithText: string, narrator: string, topic: string) => {
    setHadithLoading(true);
    setHadithExplain(null);
    try {
      const res = await fetch('/api/ai/hadith-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hadithText, narrator, topic, language }),
      });
      const data = await res.json();
      if (res.ok) setHadithExplain(data.explanation);
    } catch {
      showToast('Gagal memuat penjelasan hadits.');
    } finally {
      setHadithLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">Panduan Ibadah</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
          Sarana Ibadah &amp; Amalan Harian
        </h1>
      </div>

      {/* Scrollable clean tab bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#DCE3DD] dark:border-[#24302A]">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            onClick={() => setIbadahTool(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              ibadahTool === t.id
                ? 'bg-[#0F5132] text-white'
                : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Jadwal Sholat */}
      {ibadahTool === 'jadwal' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Jadwal Sholat — {city.name}
                </h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {prayerSchedule?.hijriDate ?? getHijriDisplay()} · {prayerSchedule?.gregorianDate ?? ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={city.name}
                  onChange={(e) => {
                    const found = CITIES.find((c) => c.name === e.target.value);
                    if (found) setCity(found);
                  }}
                  className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-1.5 text-sm"
                >
                  {CITIES.map((c) => (
                    <option key={c.name} value={c.name}>{c.name} ({c.country})</option>
                  ))}
                </select>
                <button
                  onClick={handleLocateGps}
                  aria-label="Deteksi lokasi GPS"
                  className="p-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <MapPin className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
              {prayerSchedule &&
                [
                  ['Imsak', prayerSchedule.Imsak],
                  ['Subuh', prayerSchedule.Subuh],
                  ['Terbit', prayerSchedule.Terbit],
                  ['Dzuhur', prayerSchedule.Dzuhur],
                  ['Ashar', prayerSchedule.Ashar],
                  ['Maghrib', prayerSchedule.Maghrib],
                  ['Isya', prayerSchedule.Isya],
                ].map(([label, time]) => (
                  <div key={label} className="py-3.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">{label}</span>
                    <span className="font-mono text-base font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{time}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden min-h-[260px] bg-[#16201C] text-white">
            <img src={KAABA_HERO} alt="Pelataran masjid saat fajar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
            <div className="absolute inset-0 p-6 flex flex-col justify-end space-y-4">
              <div>
                <p className="text-xs text-white/75">Waktu Langsung · Masjidil Haram, Makkah</p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">{clocks.makkah}</p>
              </div>
              <div className="pt-3 border-t border-white/20">
                <p className="text-xs text-white/75">Waktu Langsung · Masjid Nabawi, Madinah</p>
                <p className="mt-1 font-mono text-2xl font-medium tabular-nums">{clocks.madinah}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Arah Kiblat */}
      {ibadahTool === 'kiblat' && (
        <div className="max-w-xl mx-auto rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">Kompas Kiblat — {city.name}</h2>
            <p className="text-sm text-[#5E6E66] dark:text-[#8FA097] tabular-nums mt-1">
              Azimut {qiblaBearing.toFixed(1)}° · Jarak ke Ka&apos;bah {kaabaKm.toLocaleString('id-ID')} km
            </p>
          </div>

          <div className="relative w-64 h-64 mx-auto">
            <svg viewBox="0 0 240 240" className="w-full h-full">
              <circle cx="120" cy="120" r="108" fill="none" stroke="currentColor" className="text-[#DCE3DD] dark:text-[#2A3731]" strokeWidth="2" />
              <circle cx="120" cy="120" r="88" fill="none" stroke="currentColor" className="text-[#ECEFEC] dark:text-[#1E2823]" strokeWidth="1" strokeDasharray="4 4" />
              <text x="120" y="28" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">U</text>
              <text x="120" y="220" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">S</text>
              <text x="215" y="124" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">T</text>
              <text x="25" y="124" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">B</text>
              <g
                style={{
                  transform: `rotate(${qiblaBearing - heading}deg)`,
                  transformOrigin: '120px 120px',
                  transition: 'transform 180ms ease-out',
                }}
              >
                <polygon points="120,30 129,120 111,120" fill="#0F5132" />
                <polygon points="120,192 126,120 114,120" fill="#A67C35" opacity="0.4" />
                <circle cx="120" cy="120" r="7" fill="#A67C35" />
              </g>
            </svg>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setSensorActive((s) => !s)}
              className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26]"
            >
              {sensorActive ? 'Hentikan Sensor' : 'Aktifkan Sensor Kompas'}
            </button>
            <button
              onClick={handleLocateGps}
              className="px-4 py-2.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
            >
              Perbarui GPS
            </button>
          </div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
            Pada perangkat desktop tanpa magnetometer, jarum menunjukkan sudut kiblat relatif terhadap arah Utara geografis.
          </p>
        </div>
      )}

      {/* 3. Panduan Sholat */}
      {ibadahTool === 'sholat' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {PRAYER_GUIDES.map((g) => (
              <button
                key={g.id}
                onClick={() => setSelectedGuide(g.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                  selectedGuide === g.id
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A]'
                }`}
              >
                {g.category}
              </button>
            ))}
          </div>

          {(() => {
            const guide = PRAYER_GUIDES.find((g) => g.id === selectedGuide) ?? PRAYER_GUIDES[0];
            return (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
                <div>
                  <h2 className="text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">{guide.title}</h2>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{guide.summary}</p>
                </div>
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-[#DCE3DD] dark:border-[#24302A]">
                  {guide.steps.map((s, idx) => (
                    <div key={idx} className="py-5 flex flex-col sm:flex-row gap-5">
                      <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-3 self-start">
                        <PostureIcon posture={s.postureKey} />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          {idx + 1}. {s.title}
                        </h3>
                        <p className="font-arabic text-2xl text-right text-[#17211C] dark:text-[#EEF2EE]">{s.arabic}</p>
                        <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">{s.latin}</p>
                        <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF]">{s.translation}</p>
                        <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 4. Doa-Doa Harian */}
      {ibadahTool === 'doa' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {DOA_CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setDoaCat(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  doaCat === c
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {DOA_LIST.filter((d) => doaCat === 'Semua' || d.category === doaCat).map((d) => (
              <article key={d.id} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.category}</p>
                    <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">{d.title}</h3>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(`${d.title}\n${d.arabic}\n${d.latin}\n${d.translation}`);
                      showToast('Doa disalin.');
                    }}
                    aria-label="Salin doa"
                    className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <p className="font-arabic text-2xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">{d.arabic}</p>
                <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">{d.latin}</p>
                <p className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{d.translation}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* 5. Dzikir & Tasbih Digital */}
      {ibadahTool === 'dzikir' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-5">
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{activeDzikir.period} · Target {tasbihTarget}x</p>
            <p className="font-arabic text-4xl text-[#17211C] dark:text-[#EEF2EE]">{activeDzikir.arabic}</p>
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{activeDzikir.latin} — {activeDzikir.meaning}</p>

            <button
              onClick={() => {
                const next = tasbihCount + 1;
                setTasbihCount(next);
                navigator.vibrate?.(15);
                if (next === tasbihTarget) {
                  saveTasbihLog(activeDzikir.title, next, tasbihTarget);
                }
              }}
              className="w-44 h-44 mx-auto rounded-full bg-[#0F5132] text-white flex flex-col items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <span className="font-mono text-5xl font-semibold tabular-nums">{tasbihCount}</span>
              <span className="text-xs text-white/75 mt-1">Ketuk untuk hitung</span>
            </button>

            <div className="flex flex-wrap justify-center gap-2">
              {[33, 99, 100].map((t) => (
                <button
                  key={t}
                  onClick={() => { setTasbihTarget(t); setTasbihCount(0); }}
                  className={`px-3 py-1.5 text-xs font-mono rounded-lg border ${tasbihTarget === t ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
                >
                  {t}x
                </button>
              ))}
              <button
                onClick={() => setTasbihCount(0)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-[#DCE3DD] dark:border-[#24302A]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mb-4">Daftar Dzikir Pagi &amp; Petang</h3>
            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
              {DZIKIR_ITEMS.map((d, idx) => (
                <button
                  key={d.id}
                  onClick={() => { setTasbihIdx(idx); setTasbihTarget(d.target); setTasbihCount(0); }}
                  className={`w-full py-3 px-2 flex items-center justify-between text-left rounded-lg ${idx === tasbihIdx ? 'bg-[#E8F1EC] dark:bg-[#173024]' : 'hover:bg-black/[0.03]'}`}
                >
                  <div>
                    <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{d.title}</p>
                    <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.period}</p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{d.target}x</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. Kuis Hadits */}
      {ibadahTool === 'hadits' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {['Semua', 'Bukhari', 'Muslim', 'Abu Dawud', 'Tirmidzi'].map((n) => (
                <button
                  key={n}
                  onClick={() => { setNarratorFilter(n); setQIdx(0); setQPicked(null); setQScore(0); setQDone(false); setHadithExplain(null); }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${narratorFilter === n ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
                >
                  {n}
                </button>
              ))}
            </div>

            {!qDone && quizQuestions[qIdx] ? (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  HR. {quizQuestions[qIdx].narrator} · Topik {quizQuestions[qIdx].topic} · Soal {qIdx + 1}/{quizQuestions.length}
                </p>
                <p className="font-arabic text-3xl text-right text-[#17211C] dark:text-[#EEF2EE]">
                  {quizQuestions[qIdx].hadithSnippet}
                </p>
                <p className="text-base font-medium text-[#17211C] dark:text-[#EEF2EE]">{quizQuestions[qIdx].question}</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {quizQuestions[qIdx].options.map((opt, idx) => {
                    const correct = idx === quizQuestions[qIdx].correctIndex;
                    return (
                      <button
                        key={opt}
                        disabled={qPicked !== null}
                        onClick={() => {
                          setQPicked(idx);
                          if (correct) setQScore((s) => s + 10);
                        }}
                        className={`rounded-xl border p-3.5 text-left text-sm font-medium transition-colors ${
                          qPicked !== null
                            ? correct
                              ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                              : qPicked === idx
                                ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                                : 'opacity-50 border-[#DCE3DD] dark:border-[#24302A]'
                            : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {qPicked !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      onClick={() => askHadithExplain(quizQuestions[qIdx].hadithSnippet, quizQuestions[qIdx].narrator, quizQuestions[qIdx].topic)}
                      disabled={hadithLoading}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline"
                    >
                      {hadithLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Tanya Hikmah Hadits (AI)</span>
                    </button>
                    <button
                      onClick={async () => {
                        setHadithExplain(null);
                        if (qIdx + 1 < quizQuestions.length) {
                          setQIdx((i) => i + 1);
                          setQPicked(null);
                        } else {
                          setQDone(true);
                          await saveQuizScore(narratorFilter, qScore, quizQuestions.length);
                        }
                      }}
                      className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium"
                    >
                      {qIdx + 1 < quizQuestions.length ? 'Soal Berikutnya' : 'Lihat Skor'}
                    </button>
                  </div>
                )}
                {hadithExplain && (
                  <p className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-3.5 text-xs text-[#314038] dark:text-[#C4D3CB] leading-relaxed">
                    {hadithExplain}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
                <h3 className="text-xl font-semibold">Kuis Selesai</h3>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{qScore} Poin</p>
                <button
                  onClick={() => { setQIdx(0); setQPicked(null); setQScore(0); setQDone(false); }}
                  className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium"
                >
                  Main Lagi
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">Papan Peringkat</h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                Masuk atau daftar akun untuk menyimpan skor dan melihat peringkat pembelajar lainnya.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {leaderboard.map((row, i) => (
                  <div key={row.uid} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="truncate"><span className="font-mono text-xs text-[#5E6E66] mr-2">#{i + 1}</span>{row.displayName}</span>
                    <span className="font-mono text-xs tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{row.xp} XP</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. Ramadhan & Qadha Puasa */}
      {ibadahTool === 'ramadhan' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-[#0F5132] text-white p-6 space-y-3">
            <p className="text-xs text-white/75">Hitung Mundur 1 Ramadhan</p>
            <p className="font-mono text-4xl font-semibold tabular-nums">{ramadhan.daysRemaining} hari</p>
            <p className="text-sm text-white/85">Perkiraan: {ramadhan.targetDate}</p>
            <p className="text-xs text-white/70 pt-2 border-t border-white/15">
              Hari ini: {getHijriDisplay()} (acuan kalender Hijriyah)
            </p>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">Kalkulator &amp; Jadwal Qadha Puasa</h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                Validasi anti-duplikat per tanggal. Tersisa {Object.values(qadhaLogs).filter((l) => l.status === 'scheduled').length} jadwal · {Object.values(qadhaLogs).filter((l) => l.status === 'completed').length} lunas.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (qadhaLogs[qadhaDate]) {
                  showToast('Tanggal tersebut sudah tercatat di jadwal Qadha.');
                  return;
                }
                await saveQadhaLog(qadhaDate, 'scheduled', qadhaNote.trim() || undefined);
                setQadhaNote('');
                showToast('Jadwal Qadha ditambahkan.');
              }}
              className="flex flex-wrap gap-3"
            >
              <input
                type="date"
                value={qadhaDate}
                onChange={(e) => setQadhaDate(e.target.value)}
                className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                maxLength={120}
                value={qadhaNote}
                onChange={(e) => setQadhaNote(e.target.value)}
                placeholder="Catatan (opsional)"
                className="flex-1 min-w-[160px] rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">
                Jadwalkan
              </button>
            </form>

            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-[#DCE3DD] dark:border-[#24302A]">
              {Object.values(qadhaLogs)
                .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
                .map((log) => (
                  <div key={log.dateKey} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-mono tabular-nums font-medium">{log.dateKey}</span>
                      {log.note && <span className="text-xs text-[#5E6E66] ml-2">· {log.note}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => saveQadhaLog(log.dateKey, log.status === 'completed' ? 'scheduled' : 'completed', log.note)}
                        className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
                          log.status === 'completed'
                            ? 'border-[#0F5132] text-[#0F5132] dark:text-[#7BC49A]'
                            : 'border-amber-600 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {log.status === 'completed' ? 'Lunas' : 'Tandai Lunas'}
                      </button>
                      <button onClick={() => deleteQadhaLog(log.dateKey)} aria-label="Hapus" className="p-1 text-rose-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 8. Panduan Umroh */}
      {ibadahTool === 'umroh' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {(['manasik', 'counter', 'ziarah', 'persiapan'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setUmrohTab(t)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border capitalize ${umrohTab === t ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
              >
                {t === 'counter' ? "Thawaf & Sa'i" : t}
              </button>
            ))}
          </div>

          {umrohTab === 'manasik' && (
            <div className="grid md:grid-cols-2 gap-4">
              {UMROH_STEPS.map((s) => (
                <div key={s.step} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-2">
                  <p className="text-xs font-mono text-[#5E6E66]">Langkah 0{s.step}</p>
                  <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{s.title}</h3>
                  <p className="font-arabic text-2xl text-right text-[#0F5132] dark:text-[#7BC49A]">{s.arabic}</p>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{s.detail}</p>
                </div>
              ))}
            </div>
          )}

          {umrohTab === 'counter' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
                <h3 className="text-lg font-semibold">Counter Thawaf (1–7 Putaran)</h3>
                <p className="font-mono text-4xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{thawafLap} / 7</p>
                {thawafLap > 0 && (
                  <p className="text-xs italic text-[#4F5E56] dark:text-[#9FB0A7]">
                    Doa putaran {thawafLap}: {THAWAF_LAP_PRAYERS[Math.min(6, thawafLap - 1)]}
                  </p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => setThawafLap((l) => Math.min(7, l + 1))} className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">+1 Putaran</button>
                  <button onClick={() => setThawafLap(0)} className="px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm">Reset</button>
                </div>
              </div>
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
                <h3 className="text-lg font-semibold">Counter Sa&apos;i (Shafa–Marwah)</h3>
                <p className="font-mono text-4xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{saiLap} / 7</p>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {saiLap === 0 ? 'Mulai dari Bukit Shafa menuju Marwah.' : saiLap % 2 === 1 ? 'Lintasan ganjil: Shafa → Marwah' : 'Lintasan genap: Marwah → Shafa'}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setSaiLap((l) => Math.min(7, l + 1))} className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">+1 Lintasan</button>
                  <button onClick={() => setSaiLap(0)} className="px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm">Reset</button>
                </div>
              </div>
            </div>
          )}

          {umrohTab === 'ziarah' && (
            <div className="grid md:grid-cols-2 gap-4">
              {UMROH_ZIARAH.map((z) => (
                <div key={z.place} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
                  <p className="text-xs text-[#0F5132] dark:text-[#7BC49A]">{z.city}</p>
                  <h3 className="text-base font-semibold mt-1">{z.place}</h3>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{z.note}</p>
                </div>
              ))}
            </div>
          )}

          {umrohTab === 'persiapan' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
                <h3 className="text-base font-semibold">Checklist Perlengkapan</h3>
                {UMROH_CHECKLIST.map((item) => (
                  <label key={item.id} className="flex items-center gap-3 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={umrohChecked.includes(item.id)}
                      onChange={() => toggleUmrohCheck(item.id)}
                      className="accent-[#0F5132] w-4 h-4"
                    />
                    <span className={umrohChecked.includes(item.id) ? 'line-through text-[#7B8B83]' : ''}>{item.label}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-2">
                  <h3 className="text-base font-semibold">Larangan Ihram</h3>
                  <ul className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] space-y-1 list-disc list-inside">
                    {UMROH_PROHIBITIONS.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-2">
                  <h3 className="text-base font-semibold">Kamus Arab Harian</h3>
                  <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                    {UMROH_ARABIC_PHRASES.map((p) => (
                      <div key={p.latin} className="py-2 flex items-center justify-between text-xs gap-3">
                        <span className="font-arabic text-xl">{p.ar}</span>
                        <span className="text-[#5E6E66]">{p.latin}</span>
                        <span className="font-medium text-right">{p.id}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                  <strong className="text-[#17211C] dark:text-[#EEF2EE]">Kontak Darurat Jamaah:</strong> KJRI Jeddah Hotline Perlindungan WNI: <span className="font-mono">+966 503 609 667</span> · Ambulans Arab Saudi: <span className="font-mono">997</span>.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 9. Panduan Jenazah */}
      {ibadahTool === 'jenazah' && (
        <div className="grid md:grid-cols-2 gap-5">
          {JENAZAH_STAGES.map((st) => (
            <div key={st.stage} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
              <p className="text-xs font-mono text-[#0F5132] dark:text-[#7BC49A]">Tahap 0{st.stage}</p>
              <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">{st.title}</h3>
              <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{st.summary}</p>
              <ul className="space-y-1.5 text-sm text-[#3F4D46] dark:text-[#B8C7BF] list-disc list-inside">
                {st.points.map((pt) => <li key={pt}>{pt}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
