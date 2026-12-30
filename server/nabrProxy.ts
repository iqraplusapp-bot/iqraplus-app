import http from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import { encode as msgpackEncode, decode as msgpackDecode } from '@msgpack/msgpack';
import { readNabrConfig, resolveEntitlement } from './entitlements.js';

const UPSTREAM_CONNECT_TIMEOUT_MS = 15_000;

function classifyUpstreamError(err: unknown): { code: string; message: string } {
  const text = err instanceof Error ? err.message : '';
  const status = /Unexpected server response:\s*(\d{3})/i.exec(text)?.[1];
  if (status === '401' || status === '403') {
    return {
      code: 'nabr_auth_failed',
      message:
        'Autentikasi ke server Nabr ditolak. Periksa NABR_API_KEY dan izin akses realtime penyedia.',
    };
  }
  if (status === '402' || status === '429') {
    return {
      code: 'nabr_access_restricted',
      message:
        'Akses realtime Nabr dibatasi oleh paket atau kuota penyedia. Coba lagi beberapa saat lagi.',
    };
  }
  if (status) {
    return {
      code: 'upstream_error',
      message: `Server Nabr menolak koneksi (status ${status}). Coba lagi nanti.`,
    };
  }
  return {
    code: 'upstream_error',
    message: 'Koneksi ke server Nabr terputus atau tidak dapat dijangkau.',
  };
}

function isNabrUpgradePath(pathname: string): boolean {
  // In production the host may rewrite an upgrade request to the function entry
  // path, so accept the public endpoint as well as the function entry aliases.
  return (
    pathname === '/api/nabr/ws' ||
    pathname.endsWith('/nabr/ws') ||
    pathname === '/api' ||
    pathname === '/api/index' ||
    pathname === '/api/index.ts'
  );
}

export function attachNabrProxy(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '', 'http://localhost');
      if (!isNabrUpgradePath(reqUrl.pathname)) {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (clientWs) => {
        wss.emit('connection', clientWs, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs) => {
    let upstream: WebSocket | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let verified = false;
    let sessionStarted = false;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const sendError = (code: string, message: string) => {
      sendJson({ event: 'QRC_ERROR', code, message });
    };

    const clearConnectTimer = () => {
      if (connectTimer !== null) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
    };

    const closeUpstream = () => {
      sessionStarted = false;
      const current = upstream;
      upstream = null;
      if (!current) return;
      current.removeAllListeners();
      if (current.readyState === WebSocket.OPEN) current.close();
      else if (current.readyState === WebSocket.CONNECTING) current.terminate();
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearConnectTimer();
      closeUpstream();
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (raw, isBinary) => {
      if (isBinary) {
        // Binary frames from client are raw 16kHz mono s16le WAV audio chunks.
        // Nabr drops audio sent before TILAWA_SESSION_STARTED, so hold frames until the session is live.
        if (!verified || !sessionStarted || !upstream || upstream.readyState !== WebSocket.OPEN) return;
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
        upstream.send(
          msgpackEncode({
            method: 'CHECK_TILAWA_AUDIO',
            audio: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
            client_sent_at_ms: Date.now(),
          })
        );
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendError('invalid_json', 'Invalid control message.');
        return;
      }

      const method = String(msg.method ?? '');

      if (method === 'START_TILAWA_SESSION') {
        const nabr = readNabrConfig();
        if (!nabr.configured || !nabr.wsUrl) {
          sendError(
            'nabr_not_configured',
            'Nabr API belum dikonfigurasi pada server (tambahkan secret NABR_API_KEY / NABR_WS_URL yang valid).'
          );
          clientWs.close();
          return;
        }

        const check = await resolveEntitlement(typeof msg.idToken === 'string' ? msg.idToken : '');
        if (!check.proAccess) {
          const code = check.authenticated ? 'pro_subscription_required' : check.denialReason ?? 'auth_required';
          sendError(
            code,
            check.authenticated
              ? 'Mesin Nabr hanya tersedia untuk akun iqra+ Pro atau administrator terverifikasi.'
              : 'Autentikasi akun gagal. Silakan masuk kembali lalu coba lagi.'
          );
          clientWs.close();
          return;
        }

        verified = true;
        console.log(
          `[nabr] session start source=${check.proAccessSource} tier=${check.subscriptionTier}`
        );
        const baseWs = nabr.wsUrl;
        const langRaw = typeof msg.lang === 'string' ? msg.lang : 'id';
        const lang = ['ar', 'en', 'es', 'tr', 'id', 'ur'].includes(langRaw) ? langRaw : 'id';
        const sep = baseWs.includes('?') ? '&' : '?';
        const upstreamUrl = `${baseWs}${sep}${new URLSearchParams({
          api_key: nabr.apiKey,
          lang,
          audio_format: 'wav',
        }).toString()}`;

        const chapterIndex = Math.max(1, Math.min(114, Number(msg.chapter_index) || 1));
        const verseIndex = Math.max(1, Math.min(286, Number(msg.verse_index) || 1));
        const wordIndex = Math.max(1, Number(msg.word_index) || 1);
        const hafzLevel = Math.max(1, Math.min(3, Number(msg.hafz_level) || 1));
        const tajweedLevel = Math.max(1, Math.min(5, Number(msg.tajweed_level) || 1));

        // A previous upstream (if START arrives twice on one socket) must not keep emitting events.
        clearConnectTimer();
        closeUpstream();

        const nextUpstream = new WebSocket(upstreamUrl, { maxPayload: 26 * 1024 * 1024 });
        upstream = nextUpstream;

        connectTimer = setTimeout(() => {
          if (closed || upstream !== nextUpstream) return;
          sendError(
            'upstream_timeout',
            'Sesi Nabr tidak merespons dalam batas waktu. Periksa koneksi lalu coba lagi.'
          );
          clientWs.close();
        }, UPSTREAM_CONNECT_TIMEOUT_MS);

        nextUpstream.on('error', (err) => {
          if (upstream !== nextUpstream) return;
          clearConnectTimer();
          if (closed) return;
          const info = classifyUpstreamError(err);
          sendError(info.code, info.message);
          clientWs.close();
        });

        nextUpstream.on('close', () => {
          if (upstream !== nextUpstream) return;
          clearConnectTimer();
          sessionStarted = false;
          upstream = null;
          if (!closed) {
            sendJson({ event: 'TILAWA_SESSION_ENDED' });
            clientWs.close();
          }
        });

        nextUpstream.on('message', (upRaw) => {
          if (typeof upRaw === 'string') return;
          if (upstream !== nextUpstream) return;
          try {
            const buf = Buffer.isBuffer(upRaw) ? upRaw : Buffer.from(upRaw as ArrayBuffer);
            const decoded = msgpackDecode(
              new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
            ) as Record<string, unknown>;
            if (decoded.event === 'TILAWA_SESSION_STARTED' && decoded.exit_code === 6) {
              sessionStarted = true;
              clearConnectTimer();
            } else if (decoded.event === 'TILAWA_SESSION_STARTED') {
              sessionStarted = false;
            } else if (decoded.event === 'TILAWA_SESSION_ENDED') {
              sessionStarted = false;
            }
            sendJson(decoded);
            if (decoded.event === 'QRC_CLIENT_CONNECTED') {
              clearConnectTimer();
              if (nextUpstream.readyState === WebSocket.OPEN) {
                nextUpstream.send(
                  msgpackEncode({
                    method: 'START_TILAWA_SESSION',
                    chapter_index: chapterIndex,
                    verse_index: verseIndex,
                    word_index: wordIndex,
                    hafz_level: hafzLevel,
                    tajweed_level: tajweedLevel,
                  })
                );
              }
            }
          } catch {
            // ignore malformed binary packet
          }
        });
        return;
      }

      if (!verified || !upstream || upstream.readyState !== WebSocket.OPEN) return;

      if (method === 'KEEP_ALIVE') {
        upstream.send(msgpackEncode({ method: 'KEEP_ALIVE', sent_at: Date.now() }));
      } else if (method === 'RESET_TILAWA_SESSION') {
        sessionStarted = false;
        upstream.send(msgpackEncode({ method: 'RESET_TILAWA_SESSION' }));
      }
    });
  });
}
