import React, { useState } from 'react';
import { CheckCircle2, Heart, Volume2, ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { HIJAIYAH_LETTERS, TALIM_LESSONS, type TalimLesson } from '../data/talimLessons';
import { useApp } from '../contexts/AppContext';

export const TalimView: React.FC = () => {
  const { talimProgress, saveTalimProgress, addXp, hearts, loseHeart, refillHearts, showToast } = useApp();
  const [tab, setTab] = useState<'path' | 'hijaiyah'>('path');
  const [activeLesson, setActiveLesson] = useState<TalimLesson | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  const playArabicAudio = async (text: string) => {
    setSpeakingText(text);
    try {
      // Try browser Arabic speech synthesis first (instant & offline-friendly)
      if ('speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'ar-SA';
        utt.rate = 0.8;
        utt.onend = () => setSpeakingText(null);
        utt.onerror = () => setSpeakingText(null);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utt);
        return;
      }
      // Fallback to server-side Gemini TTS
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        const data = await res.json();
        const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
        audio.onended = () => setSpeakingText(null);
        await audio.play();
      } else {
        setSpeakingText(null);
      }
    } catch {
      setSpeakingText(null);
      showToast('Audio pelafalan belum tersedia di perangkat ini.');
    }
  };

  const startLesson = (lesson: TalimLesson) => {
    if (hearts === 0) {
      refillHearts();
      showToast('Nyawa belajar diisi ulang penuh.');
    }
    setActiveLesson(lesson);
    setStepIndex(0);
    setSelectedOption(null);
    setAnswered(false);
    setCorrectCount(0);
    setFinished(false);
  };

  const handleCheck = () => {
    if (!activeLesson || selectedOption === null) return;
    const ex = activeLesson.exercises[stepIndex];
    setAnswered(true);
    if (selectedOption === ex.correctIndex) {
      setCorrectCount((c) => c + 1);
    } else {
      loseHeart();
    }
  };

  const handleNext = async () => {
    if (!activeLesson) return;
    if (stepIndex + 1 < activeLesson.exercises.length) {
      setStepIndex((i) => i + 1);
      setSelectedOption(null);
      setAnswered(false);
    } else {
      const score = Math.round((correctCount / activeLesson.exercises.length) * 100);
      setFinished(true);
      await saveTalimProgress({
        lessonId: activeLesson.id,
        volume: activeLesson.volume,
        score,
        completed: score >= 50,
        attempts: 1,
      });
      if (score >= 50) {
        await addXp(activeLesson.xpReward);
        showToast(`Pelajaran selesai! +${activeLesson.xpReward} XP.`);
      }
    }
  };

  if (activeLesson) {
    const ex = activeLesson.exercises[stepIndex];
    const progressPct = finished ? 100 : ((stepIndex + (answered ? 1 : 0)) / activeLesson.exercises.length) * 100;

    return (
      <div className="max-w-2xl mx-auto py-4 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => setActiveLesson(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          <div className="flex-1 h-2.5 rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm font-mono font-medium text-rose-700 dark:text-rose-400 tabular-nums">
            <Heart className="w-4 h-4 fill-current" />
            {hearts}
          </span>
        </div>

        {!finished ? (
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                Jilid {activeLesson.volume} · Soal {stepIndex + 1} dari {activeLesson.exercises.length}
              </p>
              <h2 className="mt-2 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {ex.prompt}
              </h2>
            </div>

            {ex.arabic && (
              <div className="flex items-center justify-center gap-4 rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] py-8 px-4">
                <span className="font-arabic text-5xl sm:text-6xl text-[#17211C] dark:text-[#EEF2EE]">
                  {ex.arabic}
                </span>
                <button
                  onClick={() => playArabicAudio(ex.arabic!)}
                  aria-label="Putar pelafalan"
                  className="p-3 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#0F5132]/10 transition-colors"
                >
                  <Volume2 className={`w-5 h-5 ${speakingText === ex.arabic ? 'animate-pulse' : ''}`} />
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {ex.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === ex.correctIndex;
                let style = 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132] text-[#17211C] dark:text-[#EEF2EE]';
                if (answered) {
                  if (isCorrect) style = 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]';
                  else if (isSelected) style = 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
                  else style = 'border-[#DCE3DD] dark:border-[#24302A] opacity-55';
                } else if (isSelected) {
                  style = 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]';
                }

                return (
                  <button
                    key={opt}
                    disabled={answered}
                    onClick={() => setSelectedOption(idx)}
                    className={`rounded-xl border p-4 text-left font-medium transition-colors min-h-[56px] ${style}`}
                  >
                    <span className="font-arabic text-xl inline-block mr-2">{/[\u0600-\u06FF]/.test(opt) ? opt : ''}</span>
                    {!/[\u0600-\u06FF]/.test(opt) ? opt : ''}
                  </button>
                );
              })}
            </div>

            {answered && (
              <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-4 text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed">
                <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {selectedOption === ex.correctIndex ? 'Tepat sekali' : 'Belum tepat — simak penjelasan'}
                </p>
                <p className="mt-1">{ex.explanation}</p>
              </div>
            )}

            <div className="flex justify-end">
              {!answered ? (
                <button
                  onClick={handleCheck}
                  disabled={selectedOption === null}
                  className="px-6 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-40 transition-colors"
                >
                  Periksa Jawaban
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
                >
                  <span>{stepIndex + 1 < activeLesson.exercises.length ? 'Lanjut' : 'Selesai'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
            <h2 className="text-2xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Sesi Ta&apos;lim Selesai
            </h2>
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
              Akurasi: {Math.round((correctCount / activeLesson.exercises.length) * 100)}% · Reward +{activeLesson.xpReward} XP
            </p>
            <div className="pt-4 flex justify-center gap-3">
              <button
                onClick={() => startLesson(activeLesson)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ulangi</span>
              </button>
              <button
                onClick={() => setActiveLesson(null)}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26]"
              >
                Kembali ke Peta
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">01. Ta&apos;lim</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Belajar Baca Al-Qur&apos;an Interaktif
          </h1>
          <p className="mt-1.5 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
            Kurikulum bertahap Jilid 1 hingga Jilid 6 lengkap dengan pelafalan dan latihan makhraj.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('path')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'path' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Peta Jilid 1–6
          </button>
          <button
            onClick={() => setTab('hijaiyah')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'hijaiyah' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Huruf Hijaiyah (28)
          </button>
        </div>
      </div>

      {tab === 'path' ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {TALIM_LESSONS.map((lesson) => {
            const prog = talimProgress[lesson.id];
            return (
              <button
                key={lesson.id}
                onClick={() => startLesson(lesson)}
                className="text-left rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 hover:border-[#0F5132] dark:hover:border-[#4E9F72] transition-colors flex flex-col justify-between min-h-[200px]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    <span>Jilid {lesson.volume} · +{lesson.xpReward} XP</span>
                    {prog?.completed && (
                      <span className="inline-flex items-center gap-1 text-[#0F5132] dark:text-[#7BC49A] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {prog.score}%
                      </span>
                    )}
                  </div>
                  <p className="mt-4 font-arabic text-3xl text-right text-[#17211C] dark:text-[#EEF2EE]">
                    {lesson.arabicFocus}
                  </p>
                  <h3 className="mt-3 text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {lesson.title}
                  </h3>
                  <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
                    {lesson.subtitle}
                  </p>
                </div>
                <span className="mt-4 text-sm font-medium text-[#0F5132] dark:text-[#7BC49A]">
                  {prog?.completed ? 'Latih Ulang →' : 'Mulai Latihan →'}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
          {HIJAIYAH_LETTERS.map((l) => (
            <button
              key={l.ar}
              onClick={() => playArabicAudio(l.ar)}
              className="rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 hover:border-[#0F5132] dark:hover:border-[#4E9F72] transition-colors flex flex-col items-center text-center"
            >
              <span className="font-arabic text-4xl text-[#17211C] dark:text-[#EEF2EE]">{l.ar}</span>
              <span className="mt-1 text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{l.name}</span>
              <span className="mt-1 text-[11px] text-[#5E6E66] dark:text-[#8FA097] leading-snug">{l.makhraj}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
