import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Mic,
  MicOff,
  ShieldCheck,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  checkNabrConfigured,
  isFatalNabrErrorCode,
  NabrClientError,
  NabrLiveSession,
  type NabrResultEvent,
} from '../lib/nabrClient';
import {
  NabrTracker,
  type NabrWordHighlightState,
  type NabrWordMistake,
} from '../lib/nabrTracker';
import { SURAHS } from '../data/surahs';
import { fetchAdminNabrDiagnostics, type AdminNabrDiagnostics } from '../lib/entitlement';

export type { NabrWordHighlightState } from '../lib/nabrTracker';

export interface NabrTahsinPanelHandle {
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

interface NabrTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  contextLabel?: string;
  onWordStatuses?: (state: NabrWordHighlightState | null) => void;
  onStatusChange?: (status: 'idle' | 'connecting' | 'listening' | 'reconnecting', error?: string | null) => void;
}

const COPY = {
  id: {
    title: 'Nabr Live Tahsin (Pro)',
    subtitle: 'Koreksi bacaan & tajwid realtime per kata melalui koneksi aman server.',
    start: 'Mulai Nabr Live',
    stop: 'Berhenti',
    connecting: 'Menghubungkan…',
    reconnecting: 'Menyambung ulang…',
    listening: 'Aktif mendengarkan…',
    connected: 'Terhubung',
    disconnected: 'Terputus',
    micOn: 'Mikrofon aktif',
    micOff: 'Mikrofon nonaktif',
    notConfigured:
      'Mesin Nabr (Pro) belum dikonfigurasi pada server. Tambahkan secret NABR_API_KEY di panel Settings > Secrets.',
    signInRequired: 'Masuk dengan akun iqra+ Pro untuk memulai sesi Nabr.',
    confirmed: 'Benar',
    pending: 'Sedang Dibaca',
    skipped: 'Terlewat',
    mistakes: 'Perlu Diperbaiki',
    position: 'Posisi',
    word: 'kata',
    listeningHint: 'Mulai membaca — teks mushaf akan mengikuti bacaan Anda.',
    sessionReady: 'Sesi Nabr siap.',
    surahFinished: 'Surah selesai dibaca.',
    correction: 'Koreksi',
    noMistakeYet: 'Belum ada catatan kesalahan dari Nabr.',
    kindSubstitution: 'Penggantian kata',
    kindTajweed: 'Tajwid',
    kindLetter: 'Pelafalan huruf',
    disclaimer: 'Umpan balik otomatis membantu latihan mandiri dan tidak menggantikan guru.',
  },
  en: {
    title: 'Nabr Live Tahsin (Pro)',
    subtitle: 'Real-time word-by-word recitation & tajweed checking via secure server proxy.',
    start: 'Start Nabr Live',
    stop: 'Stop',
    connecting: 'Connecting…',
    reconnecting: 'Reconnecting…',
    listening: 'Listening live…',
    connected: 'Connected',
    disconnected: 'Disconnected',
    micOn: 'Microphone active',
    micOff: 'Microphone off',
    notConfigured:
      'Nabr Pro engine is not configured on the server yet. Add NABR_API_KEY in Settings > Secrets.',
    signInRequired: 'Sign in with an iqra+ Pro account to start a Nabr session.',
    confirmed: 'Correct',
    pending: 'Being Read',
    skipped: 'Skipped',
    mistakes: 'Needs Correction',
    position: 'Position',
    word: 'word',
    listeningHint: 'Start reciting — the mushaf text follows your recitation.',
    sessionReady: 'Nabr session is ready.',
    surahFinished: 'Surah complete.',
    correction: 'Correction',
    noMistakeYet: 'No mistakes reported by Nabr yet.',
    kindSubstitution: 'Word substitution',
    kindTajweed: 'Tajweed',
    kindLetter: 'Letter pronunciation',
    disclaimer: 'Automated feedback supports practice and does not replace a qualified teacher.',
  },
  ar: {
    title: 'Nabr Live Tahsin (Pro)',
    subtitle: 'تصحيح التلاوة والتجويد لحظياً كلمة بكلمة عبر اتصال خادم آمن.',
    start: 'ابدأ Nabr مباشر',
    stop: 'إيقاف',
    connecting: 'جارٍ الاتصال…',
    reconnecting: 'جارٍ إعادة الاتصال…',
    listening: 'يستمع الآن…',
    connected: 'متصل',
    disconnected: 'غير متصل',
    micOn: 'الميكروفون يعمل',
    micOff: 'الميكروفون متوقف',
    notConfigured: 'لم يُضبط مفتاح Nabr على الخادم بعد. أضف NABR_API_KEY في الإعدادات.',
    signInRequired: 'سجّل الدخول بحساب iqra+ Pro لبدء جلسة Nabr.',
    confirmed: 'صحيح',
    pending: 'قيد القراءة',
    skipped: 'متروك',
    mistakes: 'يحتاج تصحيحاً',
    position: 'الموضع',
    word: 'كلمة',
    listeningHint: 'ابدأ التلاوة — سيتابع نص المصحف قراءتك.',
    sessionReady: 'جلسة Nabr جاهزة.',
    surahFinished: 'اكتملت السورة.',
    correction: 'تصحيح',
    noMistakeYet: 'لم تسجل Nabr أي خطأ بعد.',
    kindSubstitution: 'استبدال كلمة',
    kindTajweed: 'تجويد',
    kindLetter: 'مخرج الحرف',
    disclaimer: 'التقييم الآلي مساعد للتدريب ولا يُغني عن معلّم متقن.',
  },
} as const;

function DiagnosticRow({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'err' }) {
  const toneClass =
    tone === 'ok'
      ? 'text-emerald-700 dark:text-emerald-300'
      : tone === 'warn'
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-rose-700 dark:text-rose-300';
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[#4F5E56] dark:text-[#9FB0A7]">{label}</span>
      <span className={`font-semibold ${toneClass}`}>{value}</span>
    </div>
  );
}

export const NabrTahsinPanel = forwardRef<NabrTahsinPanelHandle, NabrTahsinPanelProps>(({
  surahNumber,
  ayahNumber,
  contextLabel,
  onWordStatuses,
  onStatusChange,
}, ref) => {
  const { user, language, adminProAccess } = useApp();
  const c = COPY[language] ?? COPY.id;

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'listening' | 'reconnecting'>('idle');
  const [snapshot, setSnapshot] = useState<NabrWordHighlightState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<'connected' | 'disconnected'>('disconnected');
  const [micState, setMicState] = useState<'unknown' | 'ready' | 'permission_required' | 'error'>('unknown');
  const [feedbackState, setFeedbackState] = useState<'waiting' | 'receiving' | 'error'>('waiting');
  const [diagnostics, setDiagnostics] = useState<AdminNabrDiagnostics | null>(null);

  const sessionRef = useRef<NabrLiveSession | null>(null);
  const trackerRef = useRef<NabrTracker | null>(null);
  const sessionCounterRef = useRef(0);
  const startRequestRef = useRef(0);
  const activeRef = useRef(false);
  const sessionSurahRef = useRef<number | null>(null);
  const lastErrorRef = useRef<string | null>(null);
  const onWordStatusesRef = useRef(onWordStatuses);
  onWordStatusesRef.current = onWordStatuses;

  const emitSnapshot = useCallback((next: NabrWordHighlightState) => {
    setSnapshot((prev) => (prev === next ? prev : next));
    onWordStatusesRef.current?.(next);
  }, []);

  useEffect(() => {
    let active = true;
    checkNabrConfigured().then((ok) => {
      if (active) setConfigured(ok);
    });
    return () => {
      active = false;
      startRequestRef.current += 1;
      activeRef.current = false;
      sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!adminProAccess || !user) {
      setDiagnostics(null);
      return;
    }
    let active = true;
    user
      .getIdToken()
      .then((token) => fetchAdminNabrDiagnostics(token))
      .then((result) => {
        if (active) setDiagnostics(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminProAccess, user]);

  const startSession = useCallback(
    async (surahNum: number, ayahNum: number) => {
      if (!user) {
        setErrorMsg(c.signInRequired);
        return;
      }
      const requestId = ++startRequestRef.current;
      sessionRef.current?.stop();
      sessionRef.current = null;
      activeRef.current = false;
      lastErrorRef.current = null;

      setErrorMsg(null);
      setNoticeMsg(null);
      setFeedbackState('waiting');
      setMicState('unknown');
      setConnectionState('disconnected');
      setStatus('connecting');

      const tracker = new NabrTracker({
        sessionId: ++sessionCounterRef.current,
        surahNumber: surahNum,
        startAyah: ayahNum,
      });
      trackerRef.current = tracker;
      sessionSurahRef.current = surahNum;
      emitSnapshot(tracker.getSnapshot());

      let idToken: string;
      try {
        idToken = await user.getIdToken();
      } catch {
        if (startRequestRef.current !== requestId) return;
        setErrorMsg(c.signInRequired);
        setStatus('idle');
        return;
      }
      if (startRequestRef.current !== requestId) return;

      const session = new NabrLiveSession();
      sessionRef.current = session;
      activeRef.current = true;

      try {
        await session.start({
          idToken,
          getIdToken: () => user.getIdToken(true),
          surahNumber: surahNum,
          ayahNumber: ayahNum,
          wordIndex: 1,
          hafzLevel: 1,
          // Level 1 is the only Nabr v2 level that reports tajweed and phonetic mistakes.
          tajweedLevel: 1,
          lang: language,
          getResumePosition: () => tracker.getResumePosition(),
          onStatus: (next) => {
            if (startRequestRef.current !== requestId) return;
            if (next === 'connected') setConnectionState('connected');
            if (next === 'reconnecting') {
              setConnectionState('disconnected');
              setStatus('reconnecting');
            }
            if (next === 'disconnected') setConnectionState('disconnected');
          },
          onEvent: (ev) => {
            if (startRequestRef.current !== requestId) return;
            if (ev.event === 'TILAWA_SESSION_STARTED') {
              setStatus('listening');
              setMicState('ready');
              return;
            }
            if (ev.event === 'TILAWA_RESULT') {
              const next = tracker.applyResult(ev as NabrResultEvent);
              setFeedbackState('receiving');
              emitSnapshot(next);
              return;
            }
            if (ev.event === 'TILAWA_SESSION_ENDED') {
              setStatus('idle');
              setConnectionState('disconnected');
            }
          },
          onError: (msg, code) => {
            if (startRequestRef.current !== requestId) return;
            if (!isFatalNabrErrorCode(code)) {
              // Non-fatal Nabr warnings (e.g. no_active_session, internal_error): keep streaming.
              setNoticeMsg(msg);
              return;
            }
            lastErrorRef.current = msg;
            setErrorMsg(msg);
            setFeedbackState('error');
            if (code?.startsWith('mic_')) {
              setMicState(code === 'mic_permission_denied' ? 'permission_required' : 'error');
            }
            activeRef.current = false;
            setStatus('idle');
            setConnectionState('disconnected');
            session.stop();
          },
          onClose: () => {
            if (startRequestRef.current !== requestId) return;
            activeRef.current = false;
            setStatus('idle');
            setConnectionState('disconnected');
          },
        });
        if (startRequestRef.current !== requestId) return;
        setMicState('ready');
      } catch (err) {
        if (startRequestRef.current !== requestId) return;
        activeRef.current = false;
        if (err instanceof NabrClientError && err.code.startsWith('mic_')) {
          setMicState(err.code === 'mic_permission_denied' ? 'permission_required' : 'error');
        }
        setFeedbackState('error');
        setErrorMsg(lastErrorRef.current ?? (err instanceof Error ? err.message : 'Gagal memulai sesi Nabr.'));
        setStatus('idle');
        setConnectionState('disconnected');
      }
    },
    [c.signInRequired, emitSnapshot, language, user]
  );

  // A surah change while a session is live restarts Nabr at the newly selected surah.
  useEffect(() => {
    if (!activeRef.current) return;
    if (sessionSurahRef.current === null || sessionSurahRef.current === surahNumber) return;
    void startSession(surahNumber, ayahNumber);
  }, [ayahNumber, startSession, surahNumber]);

  const handleStart = () => {
    void startSession(surahNumber, ayahNumber);
  };

  const handleStop = () => {
    activeRef.current = false;
    sessionRef.current?.stop();
    sessionRef.current = null;
    setStatus('idle');
    setConnectionState('disconnected');
    setMicState('unknown');
  };

  const isActive = status === 'listening' || status === 'reconnecting' || status === 'connecting';

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  useEffect(() => {
    onStatusChangeRef.current?.(status, errorMsg);
  }, [status, errorMsg]);

  useImperativeHandle(ref, () => ({
    start: () => {
      if (!activeRef.current) void startSession(surahNumber, ayahNumber);
    },
    stop: () => {
      handleStop();
    },
    toggle: () => {
      if (isActive || activeRef.current) {
        handleStop();
      } else {
        void startSession(surahNumber, ayahNumber);
      }
    },
  }));
  const isConnected = connectionState === 'connected' && status !== 'idle';
  const nabrConfigured = diagnostics?.nabr.configured ?? configured === true;
  const micReady = micState === 'ready';
  const confirmedCount = snapshot?.confirmedKeys.size ?? 0;
  const pendingCount = snapshot?.pendingKeys.size ?? 0;
  const skippedCount = snapshot?.skippedKeys.size ?? 0;
  const mistakeCount = snapshot?.mistakes.length ?? 0;
  const latestMistake: NabrWordMistake | null = snapshot && mistakeCount > 0 ? snapshot.mistakes[mistakeCount - 1] : null;
  const surahName = SURAHS.find((s) => s.number === (snapshot?.position?.chapter ?? surahNumber))?.name ?? '';
  const kindLabel = (kind: NabrWordMistake['kind']) =>
    kind === 'substitution' ? c.kindSubstitution : kind === 'tajweed' ? c.kindTajweed : c.kindLetter;

  return (
    <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {c.title}
              {contextLabel ? ` · ${contextLabel}` : ''}
            </h3>
          </div>
          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-0.5">{c.subtitle}</p>
        </div>

        {isActive ? (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>{c.stop}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={configured === false}
            onClick={handleStart}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{c.start}</span>
          </button>
        )}
      </div>

      {/* Connection + microphone indicators */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium">
        <span
          className={`inline-flex items-center gap-1.5 ${
            isConnected
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-[#5E6E66] dark:text-[#8FA097]'
          }`}
        >
          {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>
            {status === 'reconnecting'
              ? c.reconnecting
              : isConnected
                ? c.connected
                : c.disconnected}
          </span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 ${
            micReady && isActive
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-[#5E6E66] dark:text-[#8FA097]'
          }`}
        >
          {micReady && isActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          <span>{micReady && isActive ? c.micOn : c.micOff}</span>
        </span>
        {isActive && (
          <span className="text-amber-700 dark:text-amber-300">
            {status === 'reconnecting'
              ? c.reconnecting
              : status === 'listening'
                ? c.listening
                : c.connecting}
          </span>
        )}
      </div>

      {adminProAccess && (
        <div className="space-y-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 px-3 py-2 text-[11px]">
          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Pro Testing Access: Active</span>
          </div>
          <div className="rounded-lg bg-white/80 dark:bg-[#131A17] px-3 py-2 space-y-1">
            <DiagnosticRow
              label="NABR Configuration"
              value={nabrConfigured ? 'Configured' : 'Missing'}
              tone={nabrConfigured ? 'ok' : 'err'}
            />
            <DiagnosticRow
              label="Session Connection"
              value={connectionState === 'connected' ? 'Connected' : 'Disconnected'}
              tone={connectionState === 'connected' ? 'ok' : 'warn'}
            />
            <DiagnosticRow
              label="Microphone"
              value={micReady ? 'Ready' : 'Permission Required'}
              tone={micReady ? 'ok' : micState === 'error' ? 'err' : 'warn'}
            />
            <DiagnosticRow
              label="Realtime Feedback"
              value={
                feedbackState === 'receiving' ? 'Receiving' : feedbackState === 'error' ? 'Error' : 'Waiting'
              }
              tone={feedbackState === 'receiving' ? 'ok' : feedbackState === 'error' ? 'err' : 'warn'}
            />
          </div>
        </div>
      )}

      {configured === false && (
        <div className="flex items-start gap-2 rounded-xl bg-white/80 dark:bg-[#131A17] border border-amber-200 dark:border-amber-900 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{c.notConfigured}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 px-3 py-2 text-xs text-sky-900 dark:text-sky-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {status === 'listening' && !snapshot?.resultCount && (
        <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">{c.listeningHint}</p>
      )}

      {snapshot && (isActive || snapshot.resultCount > 0) && (
        <div className="rounded-xl border border-[#E5EAE6] dark:border-[#212C27] bg-white dark:bg-[#0D1210] px-3.5 py-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#4F5E56] dark:text-[#9FB0A7]">
              {c.position}:{' '}
              <strong className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {snapshot.position
                  ? `${surahName || surahNumber} ${snapshot.position.chapter}:${snapshot.position.verse} · ${c.word} ${snapshot.position.word}`
                  : `${surahName} ${surahNumber}:${snapshot.startAyah}`}
              </strong>
            </span>
            {snapshot.surahFinished && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{c.surahFinished}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-emerald-400 dark:bg-emerald-500" />
              {c.confirmed}: {confirmedCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-sky-400 dark:bg-sky-500" />
              {c.pending}: {pendingCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-300">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-orange-400 dark:bg-orange-500" />
              {c.skipped}: {skippedCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-rose-400 dark:bg-rose-500" />
              {c.mistakes}: {mistakeCount}
            </span>
          </div>

          {latestMistake ? (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 space-y-1">
              <p className="font-semibold text-rose-800 dark:text-rose-200">
                {c.correction} · {kindLabel(latestMistake.kind)} · {latestMistake.chapter}:{latestMistake.verse}:
                {latestMistake.word}
              </p>
              <p className="text-rose-900 dark:text-rose-100 leading-relaxed">
                {latestMistake.message || kindLabel(latestMistake.kind)}
              </p>
              {latestMistake.speechLike && (
                <p dir="rtl" className="font-arabic text-lg text-rose-900 dark:text-rose-100">
                  {latestMistake.speechLike}
                </p>
              )}
            </div>
          ) : (
            <p className="text-[#5E6E66] dark:text-[#8FA097]">{c.noMistakeYet}</p>
          )}

          {mistakeCount > 1 && (
            <ul className="space-y-1 max-h-32 overflow-y-auto pe-1">
              {snapshot.mistakes
                .slice(-6)
                .reverse()
                .slice(1)
                .map((m, idx) => (
                  <li key={`${m.key}-${m.kind}-${m.letter ?? 0}-${idx}`} className="text-rose-800 dark:text-rose-200">
                    <span className="font-mono text-[11px]">
                      {m.chapter}:{m.verse}:{m.word}
                    </span>{' '}
                    · {kindLabel(m.kind)}
                    {m.message ? ` — ${m.message}` : ''}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.disclaimer}</p>
    </div>
  );
});
NabrTahsinPanel.displayName = 'NabrTahsinPanel';
