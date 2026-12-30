import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Crown, Loader2, Mic, ShieldCheck, Square } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  checkNabrConfigured,
  NabrClientError,
  NabrLiveSession,
  type NabrResultEvent,
  type NabrSubstitution,
} from '../lib/nabrClient';
import { fetchAdminNabrDiagnostics, type AdminNabrDiagnostics } from '../lib/entitlement';

export interface NabrWordHighlightState {
  surahNumber: number;
  ayahNumber: number;
  confirmedKeys: string[];
  pendingKeys: string[];
  substitutedKeys: string[];
}

interface NabrTahsinPanelProps {
  surahNumber: number;
  ayahNumber: number;
  contextLabel?: string;
  onWordStatuses?: (state: NabrWordHighlightState | null) => void;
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
    notConfigured:
      'Mesin Nabr (Pro) belum dikonfigurasi pada server. Tambahkan secret NABR_API_KEY di panel Settings > Secrets.',
    signInRequired: 'Masuk dengan akun iqra+ Pro untuk memulai sesi Nabr.',
    confirmed: 'Kata Terkonfirmasi',
    pending: 'Sedang Dibaca',
    substituted: 'Perlu Diperbaiki',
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
    notConfigured:
      'Nabr Pro engine is not configured on the server yet. Add NABR_API_KEY in Settings > Secrets.',
    signInRequired: 'Sign in with an iqra+ Pro account to start a Nabr session.',
    confirmed: 'Confirmed Words',
    pending: 'Pending',
    substituted: 'Substituted / Needs Review',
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
    notConfigured: 'لم يُضبط مفتاح Nabr على الخادم بعد. أضف NABR_API_KEY في الإعدادات.',
    signInRequired: 'سجّل الدخول بحساب iqra+ Pro لبدء جلسة Nabr.',
    confirmed: 'كلمات مؤكدة',
    pending: 'قيد القراءة',
    substituted: 'مواضع للمراجعة',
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

export const NabrTahsinPanel: React.FC<NabrTahsinPanelProps> = ({
  surahNumber,
  ayahNumber,
  contextLabel,
  onWordStatuses,
}) => {
  const { user, language, adminProAccess } = useApp();
  const c = COPY[language] ?? COPY.id;

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'listening' | 'reconnecting'>('idle');
  const [confirmedKeys, setConfirmedKeys] = useState<string[]>([]);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [substitutions, setSubstitutions] = useState<NabrSubstitution[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<'connected' | 'disconnected'>('disconnected');
  const [micState, setMicState] = useState<'unknown' | 'ready' | 'permission_required' | 'error'>('unknown');
  const [feedbackState, setFeedbackState] = useState<'waiting' | 'receiving' | 'error'>('waiting');
  const [diagnostics, setDiagnostics] = useState<AdminNabrDiagnostics | null>(null);

  const sessionRef = useRef<NabrLiveSession | null>(null);
  const confirmedRef = useRef<string[]>([]);
  const substitutedKeysRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    checkNabrConfigured().then((ok) => {
      if (active) setConfigured(ok);
    });
    return () => {
      active = false;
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

  const handleStart = async () => {
    if (!user) {
      setErrorMsg(c.signInRequired);
      return;
    }
    setErrorMsg(null);
    setConfirmedKeys([]);
    setPendingKeys([]);
    setSubstitutions([]);
    confirmedRef.current = [];
    substitutedKeysRef.current = [];
    setFeedbackState('waiting');
    setMicState('unknown');
    onWordStatuses?.(null);
    setStatus('connecting');

    try {
      const idToken = await user.getIdToken();
      const session = new NabrLiveSession();
      sessionRef.current = session;

      await session.start({
        idToken,
        getIdToken: () => user.getIdToken(true),
        surahNumber,
        ayahNumber,
        lang: language,
        onStatus: (next) => {
          if (next === 'connected') setConnectionState('connected');
          if (next === 'reconnecting') {
            setConnectionState('disconnected');
            setStatus('reconnecting');
          }
          if (next === 'disconnected') setConnectionState('disconnected');
        },
        onEvent: (ev) => {
          if (ev.event === 'TILAWA_SESSION_STARTED') {
            setStatus('listening');
            return;
          }
          if (ev.event === 'TILAWA_RESULT') {
            const res = ev as NabrResultEvent;
            setFeedbackState('receiving');
            const freshConfirmed = (res.confirmed_words ?? res.correct_words ?? []).map(
              (w) => `${w.verse}:${w.word}`
            );
            const nextPending = (res.pending_words ?? []).map((w) => `${w.verse}:${w.word}`);
            const freshSubs = res.substituted_words ?? [];
            const nextSubKeys = freshSubs.map((s) => `${s.verse}:${s.word}`);
            if (freshConfirmed.length > 0) {
              confirmedRef.current = Array.from(new Set([...confirmedRef.current, ...freshConfirmed]));
              setConfirmedKeys(confirmedRef.current);
            }
            setPendingKeys(nextPending);
            if (freshSubs.length > 0) {
              substitutedKeysRef.current = Array.from(new Set([...substitutedKeysRef.current, ...nextSubKeys]));
              setSubstitutions((prev) => [...prev, ...freshSubs]);
            }
            onWordStatuses?.({
              surahNumber,
              ayahNumber,
              confirmedKeys: confirmedRef.current,
              pendingKeys: nextPending,
              substitutedKeys: substitutedKeysRef.current,
            });
            return;
          }
          if (ev.event === 'TILAWA_SESSION_ENDED') {
            setStatus('idle');
          }
        },
        onError: (msg, code) => {
          setErrorMsg(msg);
          setFeedbackState('error');
          if (code?.startsWith('mic_')) {
            setMicState(code === 'mic_permission_denied' ? 'permission_required' : 'error');
          }
          session.stop();
          setStatus('idle');
        },
        onClose: () => {
          setStatus('idle');
          setConnectionState('disconnected');
        },
      });
      setMicState('ready');
    } catch (err) {
      if (err instanceof NabrClientError && err.code.startsWith('mic_')) {
        setMicState(err.code === 'mic_permission_denied' ? 'permission_required' : 'error');
      }
      setFeedbackState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memulai sesi Nabr.');
      setStatus('idle');
    }
  };

  const handleStop = () => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    setStatus('idle');
  };

  const isActive = status === 'listening' || status === 'reconnecting';
  const nabrConfigured = diagnostics?.nabr.configured ?? configured === true;
  const micReady = micState === 'ready';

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
            disabled={status === 'connecting' || configured === false}
            onClick={handleStart}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors"
          >
            {status === 'connecting' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            <span>{status === 'connecting' ? c.connecting : c.start}</span>
          </button>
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

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {(isActive || confirmedKeys.length > 0 || substitutions.length > 0) && (
        <div className="rounded-xl border border-[#E5EAE6] dark:border-[#212C27] bg-white dark:bg-[#0D1210] px-3.5 py-3 space-y-2 text-xs">
          <div className="flex items-center justify-between text-[#4F5E56] dark:text-[#9FB0A7]">
            <span>
              {c.confirmed}: <strong className="font-mono">{confirmedKeys.length}</strong>
              {pendingKeys.length > 0 ? ` · ${c.pending}: ${pendingKeys.length}` : ''}
            </span>
            {isActive && (
              <span className="text-amber-700 dark:text-amber-300 font-medium">
                {status === 'reconnecting' ? c.reconnecting : c.listening}
              </span>
            )}
          </div>
          {substitutions.length > 0 ? (
            <ul className="space-y-1 text-rose-800 dark:text-rose-200">
              {substitutions.map((s, idx) => (
                <li key={`${s.verse}:${s.word}-${idx}`}>
                  {c.substituted} ({s.verse}:{s.word})
                  {(s.speech_like || s.speach_like) ? ` → ${s.speech_like || s.speach_like}` : ''}
                </li>
              ))}
            </ul>
          ) : confirmedKeys.length > 0 ? (
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{c.confirmed}: {confirmedKeys.slice(-8).join(', ')}</span>
            </div>
          ) : null}
        </div>
      )}

      <p className="text-[11px] text-[#5F6E66] dark:text-[#8E9F96]">{c.disclaimer}</p>
    </div>
  );
};
