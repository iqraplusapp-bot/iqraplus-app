// Browser WebSocket client for Nabr Live (wss://api.qurani.ai/v2) through the
// server-side MessagePack bridge at /api/nabr/ws.
//
// Protocol reference: https://qurani.ai/docs/2-advanced-tools/qrc/streaming
// - Audio is 16 kHz mono s16le WAV; each CHECK_TILAWA_AUDIO frame is one whole WAV file (200 ms).
// - Audio is only streamed after TILAWA_SESSION_STARTED arrives: Nabr drops anything sent earlier.
// - Results keep arriving about every 500 ms of new audio until exit_code 8 (surah finished).

export interface NabrWordRef {
  chapter: number;
  verse: number;
  word: number;
}

export interface NabrMistakeRef extends NabrWordRef {
  /** Zero-based index in the word's phonemes, not its Arabic characters. */
  letter: number;
  speech_like: string;
  message: string;
  error_code?: string | null;
}

export interface NabrSubstitution {
  chapter: number;
  verse: number;
  word: number;
  said?: NabrWordRef | null;
  speech_like?: string;
  message?: string;
}

export interface NabrResultEvent {
  event: 'TILAWA_RESULT';
  /** 6 = success, 7 = check failed, 8 = surah finished, 0-5/9 = start config errors. */
  exit_code?: number;
  websocket_id?: string;
  request_id?: string;
  processing_time_ms?: number;
  completed_at?: number;
  client_sent_at_ms?: number | null;
  chapter_index?: number;
  verse_index?: number;
  word_index?: number;
  /** Full snapshot of words heard after the confirmed position; replaces the previous list. */
  pending_words?: NabrWordRef[];
  /** Only newly confirmed words in this result. */
  confirmed_words?: NabrWordRef[];
  /** Legacy v1 alias for confirmed_words (wss://api.qurani.ai without /v2). */
  correct_words?: NabrWordRef[];
  skipped_words?: NabrWordRef[];
  substituted_words?: NabrSubstitution[];
  tajweed_mistakes?: NabrMistakeRef[];
  letter_mistakes?: NabrMistakeRef[];
  searching?: boolean;
}

export interface NabrStatusEvent {
  event: string;
  code?: string;
  message?: string;
  exit_code?: number;
  session_id?: string;
  asr_call_count?: number;
}

export type NabrEvent = NabrResultEvent | NabrStatusEvent;

export type NabrConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export class NabrClientError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'NabrClientError';
    this.code = code;
  }
}

export interface NabrSessionPosition {
  surahNumber: number;
  ayahNumber: number;
  wordIndex?: number;
}

export interface NabrSessionOptions {
  idToken: string;
  /** Used to refresh the Firebase ID token before a reconnect attempt. */
  getIdToken?: () => Promise<string>;
  surahNumber: number;
  ayahNumber: number;
  wordIndex?: number;
  hafzLevel?: number;
  /**
   * 1 = memorization + tajweed and phonetic checks.
   * 2-5 = memorization only, so Nabr never reports tajweed or letter mistakes at those levels.
   */
  tajweedLevel?: number;
  lang: 'id' | 'en' | 'ar';
  /** Resume position used when the socket is re-established after an interruption. */
  getResumePosition?: () => NabrSessionPosition | null;
  onEvent: (ev: NabrEvent) => void;
  onError: (message: string, code?: string) => void;
  onClose?: () => void;
  onStatus?: (status: NabrConnectionStatus) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 3200; // 200 ms at 16 kHz: one complete WAV per CHECK_TILAWA_AUDIO frame
const MAX_BUFFERED_SAMPLES = CHUNK_SAMPLES * 3; // never build latency beyond ~600 ms of audio
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_DELAY_MS = 800;
const SESSION_START_TIMEOUT_MS = 12_000;
const KEEP_ALIVE_INTERVAL_MS = 15_000;
const START_ERROR_EXIT_CODES = new Set([0, 1, 2, 3, 4, 5, 9]);

/**
 * QRC_ERROR codes that end the session. Everything else (no_active_session, invalid_audio,
 * internal_error, backpressure, validation_error) is reported but the socket stays usable.
 */
export function isFatalNabrErrorCode(code?: string): boolean {
  if (!code) return false;
  return (
    code.startsWith('mic_') ||
    code.startsWith('upstream') ||
    code.startsWith('nabr_') ||
    code === 'pro_subscription_required' ||
    code === 'auth_required' ||
    code === 'ws_connect_failed' ||
    code === 'connection_lost' ||
    code === 'session_start_timeout' ||
    code === 'session_start_failed' ||
    code === 'audio_context_failed'
  );
}

/** Box-filter downsample: averages each output window so aliasing does not leak into the 16 kHz stream. */
function downsampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / (end - start);
  }
  return out;
}

function encodeWavMono16(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): ArrayBuffer {
  const byteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, byteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return buffer;
}

function mapMicrophoneError(err: unknown): NabrClientError {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return new NabrClientError(
      'Izin mikrofon ditolak atau belum diberikan. Izinkan akses mikrofon di browser lalu coba lagi.',
      'mic_permission_denied'
    );
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return new NabrClientError('Mikrofon tidak ditemukan pada perangkat ini.', 'mic_not_found');
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return new NabrClientError(
      'Mikrofon sedang digunakan aplikasi lain atau tidak dapat diakses.',
      'mic_unavailable'
    );
  }
  return new NabrClientError('Gagal mengakses mikrofon untuk sesi Nabr.', 'mic_error');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function checkNabrConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/nabr/status');
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

interface StartWaiter {
  resolve: () => void;
  reject: (err: Error) => void;
  timer: number;
}

export class NabrLiveSession {
  private ws: WebSocket | null = null;
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private keepAliveTimer: number | null = null;
  private pcmBuffer = new Float32Array(0);
  private closed = false;
  private opts: NabrSessionOptions | null = null;
  private reconnectAttempts = 0;
  private sessionReady = false;
  private surahFinished = false;
  private currentToken = '';
  private startPosition: Required<NabrSessionPosition> = {
    surahNumber: 1,
    ayahNumber: 1,
    wordIndex: 1,
  };
  private startWaiter: StartWaiter | null = null;

  async start(opts: NabrSessionOptions): Promise<void> {
    this.opts = opts;
    this.closed = false;
    this.reconnectAttempts = 0;
    this.sessionReady = false;
    this.surahFinished = false;
    this.currentToken = opts.idToken;
    this.startPosition = {
      surahNumber: opts.surahNumber,
      ayahNumber: opts.ayahNumber,
      wordIndex: opts.wordIndex ?? 1,
    };

    opts.onStatus?.('connecting');

    try {
      await this.connectSocket(opts.idToken, this.startPosition);
    } catch (err) {
      this.stop();
      throw err;
    }

    this.keepAliveTimer = window.setInterval(() => {
      if (this.canStream()) {
        this.ws?.send(JSON.stringify({ method: 'KEEP_ALIVE' }));
      }
    }, KEEP_ALIVE_INTERVAL_MS);

    await this.startAudioCapture();
  }

  private buildStartMessage(token: string, position: Required<NabrSessionPosition>): string {
    const opts = this.opts!;
    return JSON.stringify({
      method: 'START_TILAWA_SESSION',
      idToken: token,
      chapter_index: position.surahNumber,
      verse_index: position.ayahNumber,
      word_index: position.wordIndex,
      hafz_level: opts.hafzLevel ?? 1,
      tajweed_level: opts.tajweedLevel ?? 1,
      lang: opts.lang,
    });
  }

  private async openSocket(): Promise<WebSocket> {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/nabr/ws`;
    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';

    await new Promise<void>((resolve, reject) => {
      const onOpen = () => {
        cleanupListeners();
        resolve();
      };
      const onErr = () => {
        cleanupListeners();
        reject(new NabrClientError('Gagal membuka koneksi WebSocket ke server Nabr proxy.', 'ws_connect_failed'));
      };
      const cleanupListeners = () => {
        ws.removeEventListener('open', onOpen);
        ws.removeEventListener('error', onErr);
      };
      ws.addEventListener('open', onOpen);
      ws.addEventListener('error', onErr);
    });

    return ws;
  }

  private async connectSocket(
    token: string,
    position: Required<NabrSessionPosition>
  ): Promise<void> {
    const opts = this.opts!;
    const ws = await this.openSocket();
    if (this.closed) {
      ws.close();
      return;
    }
    this.ws = ws;
    this.currentToken = token;
    this.sessionReady = false;
    opts.onStatus?.('connected');

    ws.onmessage = (ev) => this.handleMessage(ws, ev);
    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return;
      this.sessionReady = false;
      if (this.surahFinished) {
        this.stop();
        return;
      }
      void this.handleUnexpectedClose();
    };

    await this.beginSession(ws, position);
  }

  /** Sends START_TILAWA_SESSION and resolves once Nabr reports TILAWA_SESSION_STARTED (exit_code 6). */
  private beginSession(ws: WebSocket, position: Required<NabrSessionPosition>): Promise<void> {
    this.sessionReady = false;
    return new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.startWaiter?.timer === timer) this.startWaiter = null;
        reject(
          new NabrClientError(
            'Sesi Nabr tidak siap dalam batas waktu. Periksa koneksi lalu coba lagi.',
            'session_start_timeout'
          )
        );
      }, SESSION_START_TIMEOUT_MS);
      this.startWaiter = { resolve, reject, timer };
      ws.send(this.buildStartMessage(this.currentToken, position));
    });
  }

  private settleStartWaiter(err?: Error): void {
    const waiter = this.startWaiter;
    if (!waiter) return;
    this.startWaiter = null;
    window.clearTimeout(waiter.timer);
    if (err) waiter.reject(err);
    else waiter.resolve();
  }

  private handleMessage(ws: WebSocket, ev: MessageEvent): void {
    if (this.closed || this.ws !== ws) return;
    if (typeof ev.data !== 'string') return;
    const opts = this.opts;
    if (!opts) return;

    let parsed: NabrEvent;
    try {
      parsed = JSON.parse(ev.data) as NabrEvent;
    } catch {
      return;
    }

    if (parsed.event === 'QRC_ERROR') {
      const errEvent = parsed as NabrStatusEvent;
      const code = errEvent.code;
      const message = errEvent.message ?? 'Terjadi kesalahan pada sesi Nabr.';
      if (code === 'no_active_session' || code === 'internal_error' || code === 'invalid_audio' || code === 'backpressure' || code === 'validation_error') {
        // Non-fatal per Nabr docs: surface the message, keep streaming.
        opts.onError(message, code);
        return;
      }
      opts.onError(message, code);
      this.settleStartWaiter(new NabrClientError(message, code ?? 'nabr_error'));
      this.stop();
      return;
    }

    if (parsed.event === 'TILAWA_SESSION_STARTED') {
      const started = parsed as NabrStatusEvent;
      const exitCode = typeof started.exit_code === 'number' ? started.exit_code : 6;
      if (START_ERROR_EXIT_CODES.has(exitCode)) {
        const err = new NabrClientError(
          `Nabr menolak konfigurasi sesi (kode ${exitCode}). Periksa surah, ayat, dan level tajwid.`,
          'session_start_failed'
        );
        opts.onError(err.message, err.code);
        this.settleStartWaiter(err);
        this.stop();
        return;
      }
      this.reconnectAttempts = 0;
      this.sessionReady = true;
      this.settleStartWaiter();
      opts.onEvent(parsed);
      return;
    }

    if (parsed.event === 'TILAWA_RESULT') {
      const res = parsed as NabrResultEvent;
      if (res.exit_code === 8) this.surahFinished = true;
      opts.onEvent(parsed);
      return;
    }

    if (parsed.event === 'TILAWA_SESSION_ENDED') {
      this.sessionReady = false;
      opts.onEvent(parsed);
      if (this.surahFinished) this.stop();
      return;
    }

    opts.onEvent(parsed);
  }

  private async startAudioCapture(): Promise<void> {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      this.stop();
      throw mapMicrophoneError(err);
    }
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;

    let audioCtx: AudioContext;
    try {
      try {
        audioCtx = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
      } catch {
        audioCtx = new AudioContext();
      }
    } catch {
      this.stop();
      throw new NabrClientError('Audio browser tidak dapat diinisialisasi pada perangkat ini.', 'audio_context_failed');
    }
    this.audioCtx = audioCtx;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const source = audioCtx.createMediaStreamSource(stream);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    this.pcmBuffer = new Float32Array(0);

    processor.onaudioprocess = (audioEv) => {
      if (!this.canStream()) return;
      const input = audioEv.inputBuffer.getChannelData(0);
      const down = downsampleFloat32(input, audioCtx.sampleRate, TARGET_SAMPLE_RATE);
      this.appendSamples(down);
      while (this.pcmBuffer.length >= CHUNK_SAMPLES) {
        const chunk = this.pcmBuffer.slice(0, CHUNK_SAMPLES);
        this.pcmBuffer = this.pcmBuffer.slice(CHUNK_SAMPLES);
        const wav = encodeWavMono16(chunk, TARGET_SAMPLE_RATE);
        try {
          this.ws?.send(wav);
        } catch {
          return;
        }
      }
    };

    const mute = audioCtx.createGain();
    mute.gain.value = 0;
    source.connect(processor);
    processor.connect(mute);
    mute.connect(audioCtx.destination);
  }

  private appendSamples(samples: Float32Array): void {
    if (samples.length === 0) return;
    const pending = this.pcmBuffer;
    const overflow = pending.length + samples.length - MAX_BUFFERED_SAMPLES;
    if (overflow > 0) {
      // Drop the oldest audio instead of letting latency grow.
      const dropFromPending = Math.min(pending.length, overflow);
      const remaining = pending.subarray(dropFromPending);
      const kept = samples.subarray(Math.max(0, overflow - dropFromPending));
      const next = new Float32Array(remaining.length + kept.length);
      next.set(remaining, 0);
      next.set(kept, remaining.length);
      this.pcmBuffer = next;
      return;
    }
    const next = new Float32Array(pending.length + samples.length);
    next.set(pending, 0);
    next.set(samples, pending.length);
    this.pcmBuffer = next;
  }

  private canStream(): boolean {
    return (
      !this.closed &&
      this.sessionReady &&
      !this.surahFinished &&
      this.ws !== null &&
      this.ws.readyState === WebSocket.OPEN
    );
  }

  private async handleUnexpectedClose(): Promise<void> {
    const opts = this.opts;
    if (!opts || this.closed || this.surahFinished) return;

    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      opts.onError(
        'Koneksi ke server Nabr terputus dan tidak dapat dipulihkan. Periksa jaringan lalu mulai ulang sesi.',
        'connection_lost'
      );
      this.stop();
      return;
    }

    this.reconnectAttempts += 1;
    opts.onStatus?.('reconnecting');
    await sleep(RECONNECT_BASE_DELAY_MS * 2 ** (this.reconnectAttempts - 1));
    if (this.closed) return;

    try {
      const token = opts.getIdToken ? await opts.getIdToken() : this.currentToken;
      const resume = opts.getResumePosition?.() ?? this.startPosition;
      await this.connectSocket(token, {
        surahNumber: resume.surahNumber,
        ayahNumber: resume.ayahNumber,
        wordIndex: resume.wordIndex ?? 1,
      });
    } catch {
      if (this.closed) return;
      void this.handleUnexpectedClose();
    }
  }

  /** Tears the session down and releases the microphone. */
  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.sessionReady = false;
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    this.settleStartWaiter(new NabrClientError('Sesi Nabr dihentikan.', 'session_stopped'));
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ method: 'RESET_TILAWA_SESSION' }));
        } catch {
          // ignore: socket is being torn down
        }
        window.setTimeout(() => {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }, 120);
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
    this.pcmBuffer = new Float32Array(0);
    this.opts?.onStatus?.('disconnected');
    this.opts?.onClose?.();
  }
}
