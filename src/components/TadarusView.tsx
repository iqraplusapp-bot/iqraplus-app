import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Volume2, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { highlightTajwidWords, TAJWID_LEGEND } from '../lib/tajwid';

interface TahsinEvaluation {
  overallScore: number;
  makhrajScore: number;
  tajwidScore: number;
  fluencyScore: number;
  summary: string;
  corrections: { segment: string; rule: string; status: string; tip: string }[];
  nextDrill: string;
}

export const TadarusView: React.FC = () => {
  const {
    language,
    khatamPlan,
    saveKhatamPlan,
    tadarusLogs,
    addTadarusLog,
    tahsinLogs,
    addTahsinLog,
    addXp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'tahsin' | 'khatam'>('tahsin');
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [showTajwid, setShowTajwid] = useState(true);

  // Audio recording state
  const [recording, setRecording] = useState(false);
  const [recitedText, setRecitedText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState('audio/webm');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<TahsinEvaluation | null>(null);
  const [transcription, setTranscription] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  // Khatam logging form state
  const [logSurah, setLogSurah] = useState(1);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(7);
  const [pagesRead, setPagesRead] = useState(2);
  const [logNote, setLogNote] = useState('');
  const [targetDaysInput, setTargetDaysInput] = useState(30);

  useEffect(() => {
    let active = true;
    fetchSurahAyahs(selectedSurah).then((res) => {
      if (active) {
        setAyahs(res.ayahs);
        setSelectedAyahNum(res.ayahs[0]?.number ?? 1);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSurah]);

  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];
  const currentAyah = ayahs.find((a) => a.number === selectedAyahNum) ?? ayahs[0];

  const startRecording = async () => {
    setAnalysisError(null);
    setEvaluation(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setAudioMime(mr.mimeType || 'audio/webm');
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          const base64 = result.includes(',') ? result.split(',')[1] : '';
          setAudioBase64(base64 || null);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      showToast('Izin mikrofon diperlukan untuk merekam suara. Anda juga dapat mengetik bacaan di bawah.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const runAiTahsin = async () => {
    if (!currentAyah) return;
    if (!audioBase64 && !recitedText.trim()) {
      setAnalysisError('Rekam suara bacaan atau ketik teks bacaan Anda terlebih dahulu.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await fetch('/api/ai/tahsin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: audioMime,
          recitedText: recitedText.trim() || undefined,
          expectedArabic: currentAyah.arabic,
          expectedTransliteration: currentAyah.latin,
          surahName: surahMeta.name,
          ayahNumber: currentAyah.number,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalysisError(data.error || 'Analisis AI Tahsin gagal.');
        return;
      }
      setTranscription(data.transcription);
      setEvaluation(data.evaluation);
      await addTahsinLog({
        surahNumber: surahMeta.number,
        ayahNumber: currentAyah.number,
        surahName: surahMeta.name,
        overallScore: Number(data.evaluation?.overallScore ?? 0),
        summary: String(data.evaluation?.summary ?? ''),
      });
      await addXp(15);
    } catch {
      setAnalysisError('Tidak dapat terhubung ke server AI Tahsin. Pastikan Anda sedang online.');
    } finally {
      setAnalyzing(false);
    }
  };

  const playReferenceAudio = () => {
    if (currentAyah?.audioUrl) {
      new Audio(currentAyah.audioUrl).play().catch(() => showToast('Gagal memutar audio qari.'));
    } else if (currentAyah && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(currentAyah.arabic);
      u.lang = 'ar-SA';
      u.rate = 0.78;
      window.speechSynthesis.speak(u);
    } else {
      showToast('Audio rujukan membutuhkan koneksi internet.');
    }
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = SURAHS.find((s) => s.number === logSurah) ?? SURAHS[0];
    const safeTo = Math.max(fromAyah, Math.min(m.ayahCount, toAyah));
    await addTadarusLog({
      surahNumber: m.number,
      surahName: m.name,
      fromAyah,
      toAyah: safeTo,
      pagesRead: Math.max(0.5, pagesRead),
      juz: m.startJuz,
      note: logNote.trim() || undefined,
      dateKey: new Date().toISOString().slice(0, 10),
    });
    await addXp(10);
    setLogNote('');
  };

  const dailyTarget = khatamPlan ? (khatamPlan.totalPages / khatamPlan.targetDays).toFixed(1) : '20.1';
  const khatamPct = khatamPlan ? Math.min(100, (khatamPlan.completedPages / khatamPlan.totalPages) * 100) : 0;

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">02. Tadarus</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Bacaan, Khatam &amp; AI Tahsin
          </h1>
          <p className="mt-1.5 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
            Latih kelancaran bacaan dengan evaluasi makhraj &amp; tajwid AI serta pantau target khatam harian.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('tahsin')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'tahsin' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Studio AI Tahsin
          </button>
          <button
            onClick={() => setTab('khatam')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'khatam' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Setor Khatam
          </button>
        </div>
      </div>

      {tab === 'tahsin' ? (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            {/* Selector bar */}
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedSurah}
                onChange={(e) => setSelectedSurah(Number(e.target.value))}
                className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-sm text-[#17211C] dark:text-[#EEF2EE]"
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.name} ({s.ayahCount} ayat)
                  </option>
                ))}
              </select>

              <select
                value={selectedAyahNum}
                onChange={(e) => {
                  setSelectedAyahNum(Number(e.target.value));
                  setEvaluation(null);
                  setTranscription(null);
                  setAudioBase64(null);
                }}
                className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-sm text-[#17211C] dark:text-[#EEF2EE]"
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number}>
                    Ayat {a.number}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs text-[#4F5E56] dark:text-[#9FB0A7] ml-auto cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTajwid}
                  onChange={(e) => setShowTajwid(e.target.checked)}
                  className="accent-[#0F5132]"
                />
                <span>Warna Tajwid</span>
              </label>
            </div>

            {/* Ayah Display Card */}
            {currentAyah && (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  <span>QS. {surahMeta.name} ({surahMeta.arabicName}) · Ayat {currentAyah.number}</span>
                  <button
                    onClick={playReferenceAudio}
                    className="inline-flex items-center gap-1.5 text-[#0F5132] dark:text-[#7BC49A] font-medium hover:underline"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Dengar Qari</span>
                  </button>
                </div>

                <p className="font-arabic text-3xl sm:text-4xl text-right leading-[2.3] text-[#17211C] dark:text-[#EEF2EE]">
                  {showTajwid
                    ? highlightTajwidWords(currentAyah.arabic).map((seg, i) => (
                        <span
                          key={i}
                          className={
                            seg.rule === 'normal'
                              ? ''
                              : `tajwid-${seg.rule}`
                          }
                        >
                          {seg.text}{' '}
                        </span>
                      ))
                    : currentAyah.arabic}
                </p>

                <div className="pt-2 border-t border-[#ECEFEC] dark:border-[#1E2823] space-y-1.5">
                  <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">{currentAyah.latin}</p>
                  <p className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{currentAyah.translation}</p>
                </div>

                {showTajwid && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {TAJWID_LEGEND.map((item) => (
                      <span key={item.key} className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${item.colorClass}`} />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Recording & Analysis Panel */}
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                {!recording ? (
                  <button
                    onClick={startRecording}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0B3E26] transition-colors"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Rekam Bacaan</span>
                  </button>
                ) : (
                  <button
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-800 transition-colors"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span>Hentikan Rekaman</span>
                  </button>
                )}

                <button
                  onClick={runAiTahsin}
                  disabled={analyzing || (!audioBase64 && !recitedText.trim())}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#0F5132] dark:border-[#4E9F72] px-5 py-2.5 text-sm font-medium text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#0F5132]/8 disabled:opacity-45 transition-colors"
                >
                  {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Analisis AI Tahsin</span>
                </button>

                {recording && (
                  <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                    Sedang merekam suara…
                  </span>
                )}
                {!recording && audioBase64 && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Audio siap dianalisis
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1.5">
                  Atau ketik transkripsi bacaan (opsional jika tidak memakai mikrofon)
                </label>
                <textarea
                  rows={2}
                  value={recitedText}
                  onChange={(e) => setRecitedText(e.target.value)}
                  placeholder="Contoh: Bismillahirrahmanirrahim..."
                  className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
                />
              </div>

              {analysisError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{analysisError}</span>
                </div>
              )}

              {evaluation && (
                <div className="pt-4 border-t border-[#DCE3DD] dark:border-[#24302A] space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Skor Total</p>
                      <p className="text-2xl font-mono font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{evaluation.overallScore}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Makhraj</p>
                      <p className="text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">{evaluation.makhrajScore}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Tajwid</p>
                      <p className="text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">{evaluation.tajwidScore}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Kelancaran</p>
                      <p className="text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">{evaluation.fluencyScore}</p>
                    </div>
                  </div>

                  {transcription && (
                    <div className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">
                      <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">Bacaan terdeteksi: </span>
                      <span className="font-arabic text-xl inline-block">{transcription}</span>
                    </div>
                  )}

                  <p className="text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed">{evaluation.summary}</p>

                  <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
                    {evaluation.corrections.map((c, idx) => (
                      <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="font-arabic text-xl text-[#17211C] dark:text-[#EEF2EE] mr-3">{c.segment}</span>
                          <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.rule}</span>
                          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-0.5">{c.tip}</p>
                        </div>
                        <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          c.status === 'baik' ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-amber-700 dark:text-amber-400'
                        }`}>
                          {c.status === 'baik' ? 'Sudah baik' : c.status === 'koreksi' ? 'Perlu koreksi' : 'Perhatikan'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Latihan berikutnya:</strong> {evaluation.nextDrill}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right sidebar: Recent Tahsin Logs */}
          <div className="lg:col-span-4 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Riwayat Evaluasi Tahsin
            </h3>
            {tahsinLogs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097]">
                Belum ada riwayat tahsin. Rekam satu ayat untuk mendapatkan umpan balik AI pertama Anda.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {tahsinLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">
                        QS. {log.surahName} : {log.ayahNumber}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                        {log.overallScore}/100
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#5E6E66] dark:text-[#8FA097] line-clamp-2">{log.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Khatam Planner & Progress */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Rencana Khatam 30 Juz
                  </h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                    {khatamPlan
                      ? `Target ${khatamPlan.targetDays} hari · ±${dailyTarget} halaman/hari`
                      : 'Atur target hari khatam untuk melacak progres Anda.'}
                  </p>
                </div>
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                  {khatamPct.toFixed(0)}%
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
                <div className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all" style={{ width: `${khatamPct}%` }} />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={targetDaysInput}
                  onChange={(e) => setTargetDaysInput(Number(e.target.value))}
                  className="w-24 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                />
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">hari</span>
                <button
                  onClick={() => saveKhatamPlan(targetDaysInput)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  Simpan Target
                </button>
              </div>
            </div>

            <form
              onSubmit={handleLogSubmit}
              className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Setor Bacaan Harian
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Surah</label>
                  <select
                    value={logSurah}
                    onChange={(e) => setLogSurah(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>{s.number}. {s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Jumlah Halaman</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="60"
                    value={pagesRead}
                    onChange={(e) => setPagesRead(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Dari Ayat</label>
                  <input
                    type="number"
                    min={1}
                    value={fromAyah}
                    onChange={(e) => setFromAyah(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Sampai Ayat</label>
                  <input
                    type="number"
                    min={fromAyah}
                    value={toAyah}
                    onChange={(e) => setToAyah(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                maxLength={300}
                value={logNote}
                onChange={(e) => setLogNote(e.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
              >
                Simpan Setoran
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Riwayat Setoran Tadarus
            </h3>
            {tadarusLogs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097]">
                Belum ada setoran tadarus tercatat.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {tadarusLogs.map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium text-[#17211C] dark:text-[#EEF2EE]">
                        QS. {l.surahName} : {l.fromAyah}–{l.toAyah}
                      </p>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                        {l.dateKey} · Juz {l.juz}{l.note ? ` · ${l.note}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                      +{l.pagesRead} hlm
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
