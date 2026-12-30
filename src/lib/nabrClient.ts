// Browser WebSocket client for Pro-tier Nabr (wss://api.qurani.ai/v2)
// via the server-side MessagePack bridge at /api/nabr/ws.
// Streams 16 kHz mono s16le WAV chunks (200 ms) from the microphone.

export interface NabrWordRef {
  verse: number;
  word: number;
}

export interface NabrSubstitution {
  verse: number;
  word: number;
  speech_like?: string;
  speach_like?: string;
}

export interface NabrResultEvent {
  event: 'TILAWA_RESULT';
  exit_code?: number;
  confirmed_words?: NabrWordRef[];
  correct_words?: NabrWordRef[];
  pending_words?: NabrWordRef[];
  substituted_words?: NabrSubstitution[];
}

export interface NabrStatusEvent {
  event: string;
  code?: string;
  message?: string;
  exit_code?: number;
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

export interface NabrSessionOptions {
  idToken: string;
  /** Used to refresh the Firebase ID token before a reconnect attempt. */
  getIdToken?: () => Promise<string>;
  surahNumber: number;
  ayahNumber: number;
  wordIndex?: number;
  hafzLevel?: number;
  tajweedLevel?: number;
  lang: 'id' | 'en' | 'ar';
  onEvent: (ev: NabrEvent) => void;
  onError: (message: string, code?: string) => void;
  onClose?: () => void;
  onStatus?: (status: NabrConnectionStatus) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 3200; // 200 ms at 16 kHz
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_DELAY_MS = 800;

function downsampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[idx + 1] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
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

export class NabrLiveSession {
  private ws: WebSocket | null = null;
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private keepAliveTimer: number | null = null;
  private pcmBuffer: number[] = [];
  private closed = false;
  private opts: NabrSessionOptions | null = null;
  private reconnectAttempts = 0;

  async start(opts: NabrSessionOptions): Promise<void> {
    this.opts = opts;
    this.closed = false;
    this.reconnectAttempts = 0;

    await this.connectSocket(opts.idToken);

    this.keepAliveTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ method: 'KEEP_ALIVE' }));
      }
    }, 5000);

    // Capture microphone & stream 200 ms 16 kHz mono WAV chunks
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      this.stop();
      throw mapMicrophoneError(err);
    }
    this.stream = stream;

    let audioCtx: AudioContext;
    try {
      audioCtx = new AudioContext();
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

    processor.onaudioprocess = (audioEv) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const input = audioEv.inputBuffer.getChannelData(0);
      const down = downsampleFloat32(input, audioCtx.sampleRate, TARGET_SAMPLE_RATE);
      for (let i = 0; i < down.length; i++) {
        this.pcmBuffer.push(down[i]);
      }
      while (this.pcmBuffer.length >= CHUNK_SAMPLES) {
        const chunk = new Float32Array(this.pcmBuffer.splice(0, CHUNK_SAMPLES));
        const wav = encodeWavMono16(chunk, TARGET_SAMPLE_RATE);
        this.ws.send(wav);
      }
    };

    source.connect(processor);
    processor.connect(audioCtx.destination);
  }

  private buildStartMessage(token: string): string {
    const opts = this.opts!;
    return JSON.stringify({
      method: 'START_TILAWA_SESSION',
      idToken: token,
      chapter_index: opts.surahNumber,
      verse_index: opts.ayahNumber,
      word_index: opts.wordIndex ?? 1,
      hafz_level: opts.hafzLevel ?? 1,
      tajweed_level: opts.tajweedLevel ?? 2,
      lang: opts.lang,
    });
  }

  private async connectSocket(token: string): Promise<void> {
    const opts = this.opts!;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/nabr/ws`;

    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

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

    opts.onStatus?.('connected');

    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      let parsed: NabrEvent;
      try {
        parsed = JSON.parse(ev.data) as NabrEvent;
      } catch {
        return;
      }
      if (parsed.event === 'QRC_ERROR') {
        const errEvent = parsed as NabrStatusEvent;
        opts.onError(
          errEvent.message ?? 'Terjadi kesalahan pada sesi Nabr.',
          errEvent.code
        );
        return;
      }
      if (parsed.event === 'TILAWA_SESSION_STARTED' || parsed.event === 'TILAWA_RESULT') {
        this.reconnectAttempts = 0;
      }
      opts.onEvent(parsed);
      if (parsed.event === 'TILAWA_SESSION_ENDED') {
        this.stop();
      }
    };

    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return;
      void this.handleUnexpectedClose();
    };

    ws.send(this.buildStartMessage(token));
  }

  private async handleUnexpectedClose(): Promise<void> {
    const opts = this.opts;
    if (!opts || this.closed) return;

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
      const token = opts.getIdToken ? await opts.getIdToken() : opts.idToken;
      await this.connectSocket(token);
    } catch {
      void this.handleUnexpectedClose();
    }
  }

  /** Marks that a recording session is being torn down by the user or after an error. */
  stop(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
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
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
        this.ws.close();
      }
      this.ws = null;
    }
    this.pcmBuffer = [];
    this.opts?.onStatus?.('disconnected');
    this.opts?.onClose?.();
  }
}
