import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import WebSocket, { WebSocketServer } from 'ws';
import { encode as msgpackEncode, decode as msgpackDecode } from '@msgpack/msgpack';

dotenv.config();

const firebaseConfigJson = JSON.parse(
  fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'firebase-applet-config.json'), 'utf8')
) as { projectId: string; apiKey: string; firestoreDatabaseId: string };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '12mb' }));

// Shared Gemini client for text & structured analysis
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta Gemini client for audio transcription & TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Layanan AI belum dikonfigurasi. Periksa GEMINI_API_KEY pada panel Settings > Secrets.',
    });
    return false;
  }
  return true;
}

function handleGeminiError(
  res: express.Response,
  label: string,
  err: unknown,
  fallbackMessage: string
): void {
  const e = err as {
    status?: number;
    statusCode?: number;
    message?: string;
    body?: unknown;
    cause?: { statusCode?: number; body?: unknown };
  };

  let status = Number(e?.status ?? e?.statusCode ?? e?.cause?.statusCode ?? 0) || 502;
  let detailMessage = '';
  let reason = '';

  const rawBody = e?.body ?? e?.cause?.body;
  if (typeof rawBody === 'string' && rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody);
      const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
      if (errObj) {
        if (typeof errObj.code === 'number') status = errObj.code;
        if (typeof errObj.message === 'string') detailMessage = errObj.message;
        const details = Array.isArray(errObj.details) ? errObj.details : [];
        const info = details.find((d: { reason?: string }) => typeof d?.reason === 'string');
        if (info?.reason) reason = info.reason;
      }
    } catch {
      // ignore unparseable body
    }
  }

  const isAuthError =
    status === 401 ||
    status === 403 ||
    reason === 'ACCOUNT_STATE_INVALID' ||
    reason === 'API_KEY_INVALID' ||
    /UNAUTHENTICATED|API_KEY_INVALID|ACCOUNT_STATE_INVALID/i.test(detailMessage);

  console.error(`${label}:`, {
    status,
    reason: reason || undefined,
    message: detailMessage || (e?.message ?? fallbackMessage),
  });

  if (isAuthError) {
    res.status(status === 403 ? 403 : 401).json({
      error:
        reason === 'ACCOUNT_STATE_INVALID'
          ? 'Kunci API Gemini yang terpasang tidak aktif karena service account terkait telah dinonaktifkan atau dihapus. Silakan pilih atau perbarui GEMINI_API_KEY di panel Settings > Secrets.'
          : 'Autentikasi API Gemini gagal (401/403). Periksa atau pilih ulang GEMINI_API_KEY di panel Settings > Secrets.',
      code: reason || 'UNAUTHENTICATED',
    });
    return;
  }

  if (status === 429) {
    res.status(429).json({
      error: 'Kuota API Gemini sedang habis atau terkena batas laju (429). Coba lagi sebentar atau periksa tier kunci API di Settings > Secrets.',
      code: reason || 'RESOURCE_EXHAUSTED',
    });
    return;
  }

  const safeStatus = status >= 400 && status < 600 ? status : 502;
  res.status(safeStatus).json({
    error: detailMessage || (err instanceof Error ? err.message : fallbackMessage),
    ...(reason ? { code: reason } : {}),
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'iqra+' });
});

// Nabr Pro engine status (never exposes API key)
app.get('/api/nabr/status', (_req, res) => {
  res.json({
    configured: Boolean(process.env.NABR_API_KEY && process.env.NABR_API_KEY.trim()),
    protocol: 'wss-msgpack-v2',
  });
});

interface NabrProCheckResult {
  allowed: boolean;
  uid?: string;
  reason?: string;
}

async function verifyNabrProUser(idToken: string): Promise<NabrProCheckResult> {
  if (!idToken || typeof idToken !== 'string') {
    return { allowed: false, reason: 'auth_required' };
  }
  try {
    // 1. Verify Firebase ID token via Identity Toolkit accounts:lookup (no Admin IAM needed)
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfigJson.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!authRes.ok) {
      return { allowed: false, reason: 'invalid_token' };
    }
    const authData = (await authRes.json()) as { users?: { localId?: string }[] };
    const uid = authData.users?.[0]?.localId;
    if (!uid) {
      return { allowed: false, reason: 'invalid_token' };
    }

    // 2. Read users/{uid} using the caller's own Bearer token (enforced by firestore.rules)
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfigJson.projectId)}/databases/${encodeURIComponent(firebaseConfigJson.firestoreDatabaseId)}/documents/users/${encodeURIComponent(uid)}`;
    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!fsRes.ok) {
      return { allowed: false, uid, reason: 'profile_unreadable' };
    }
    const docData = (await fsRes.json()) as {
      fields?: { subscriptionTier?: { stringValue?: string } };
    };
    const tier = docData.fields?.subscriptionTier?.stringValue ?? 'free';
    if (tier !== 'pro') {
      return { allowed: false, uid, reason: 'pro_subscription_required' };
    }
    return { allowed: true, uid };
  } catch {
    return { allowed: false, reason: 'verification_failed' };
  }
}

function attachNabrProxy(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '', 'http://localhost');
      if (reqUrl.pathname !== '/api/nabr/ws') {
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
    let verified = false;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (upstream && upstream.readyState === WebSocket.OPEN) {
        upstream.close();
      }
      upstream = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (raw, isBinary) => {
      if (isBinary) {
        // Binary frames from client are raw 16kHz mono s16le WAV audio chunks
        if (!verified || !upstream || upstream.readyState !== WebSocket.OPEN) return;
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
        sendJson({ event: 'QRC_ERROR', code: 'invalid_json', message: 'Invalid control message.' });
        return;
      }

      const method = String(msg.method ?? '');

      if (method === 'START_TILAWA_SESSION') {
        const nabrKey = (process.env.NABR_API_KEY ?? '').trim();
        if (!nabrKey) {
          sendJson({
            event: 'QRC_ERROR',
            code: 'nabr_not_configured',
            message: 'Nabr API belum dikonfigurasi pada server (tambahkan secret NABR_API_KEY).',
          });
          clientWs.close();
          return;
        }

        const idToken = typeof msg.idToken === 'string' ? msg.idToken : '';
        const check = await verifyNabrProUser(idToken);
        if (!check.allowed) {
          sendJson({
            event: 'QRC_ERROR',
            code: check.reason ?? 'pro_subscription_required',
            message:
              check.reason === 'pro_subscription_required'
                ? 'Mesin Nabr hanya tersedia untuk akun iqra+ Pro.'
                : 'Autentikasi akun Pro gagal. Silakan masuk ulang.',
          });
          clientWs.close();
          return;
        }

        verified = true;
        const baseWs = (process.env.NABR_WS_URL ?? 'wss://api.qurani.ai/v2').trim();
        const langRaw = typeof msg.lang === 'string' ? msg.lang : 'id';
        const lang = ['ar', 'en', 'es', 'tr', 'id', 'ur'].includes(langRaw) ? langRaw : 'id';
        const sep = baseWs.includes('?') ? '&' : '?';
        const upstreamUrl = `${baseWs}${sep}${new URLSearchParams({
          api_key: nabrKey,
          lang,
          audio_format: 'wav',
        }).toString()}`;

        const chapterIndex = Math.max(1, Math.min(114, Number(msg.chapter_index) || 1));
        const verseIndex = Math.max(1, Math.min(286, Number(msg.verse_index) || 1));
        const wordIndex = Math.max(1, Number(msg.word_index) || 1);
        const hafzLevel = Math.max(1, Math.min(3, Number(msg.hafz_level) || 1));
        const tajweedLevel = Math.max(1, Math.min(5, Number(msg.tajweed_level) || 1));

        upstream = new WebSocket(upstreamUrl, { maxPayload: 26 * 1024 * 1024 });

        upstream.on('error', () => {
          sendJson({
            event: 'QRC_ERROR',
            code: 'upstream_error',
            message: 'Koneksi ke server Nabr terputus.',
          });
          clientWs.close();
        });

        upstream.on('close', () => {
          if (!closed) {
            sendJson({ event: 'TILAWA_SESSION_ENDED' });
            clientWs.close();
          }
        });

        upstream.on('message', (upRaw) => {
          if (typeof upRaw === 'string') return;
          try {
            const buf = Buffer.isBuffer(upRaw) ? upRaw : Buffer.from(upRaw as ArrayBuffer);
            const decoded = msgpackDecode(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)) as Record<string, unknown>;
            sendJson(decoded);
            if (decoded.event === 'QRC_CLIENT_CONNECTED' && upstream && upstream.readyState === WebSocket.OPEN) {
              upstream.send(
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
        upstream.send(msgpackEncode({ method: 'RESET_TILAWA_SESSION' }));
      }
    });
  });
}

// 1. AI Tahsin Analyzer (Realtime Recitation Feedback)
app.post('/api/ai/tahsin', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const {
      audioBase64,
      mimeType,
      recitedText,
      expectedArabic,
      expectedTransliteration,
      surahName,
      ayahNumber,
      language,
    } = req.body ?? {};

    if (!expectedArabic || typeof expectedArabic !== 'string') {
      res.status(400).json({ error: 'Teks ayat rujukan (expectedArabic) wajib dikirim.' });
      return;
    }

    let transcription = typeof recitedText === 'string' ? recitedText.trim() : '';

    if (audioBase64 && typeof audioBase64 === 'string') {
      const safeMime = typeof mimeType === 'string' && mimeType.startsWith('audio/')
        ? mimeType.split(';')[0]
        : 'audio/webm';

      const transInteraction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: safeMime,
          },
          {
            type: 'text',
            text: 'Transkripsikan bacaan Al-Qur\'an dalam audio ini secara akurat menggunakan huruf Arab berharakat jika terdengar jelas. Keluarkan hanya teks transkripsinya saja tanpa komentar tambahan.',
          },
        ],
        store: false,
      });

      transcription = (transInteraction.output_text ?? '').trim();
    }

    if (!transcription) {
      res.status(400).json({
        error: 'Tidak ada bacaan yang terdeteksi. Coba rekam ulang di tempat lebih tenang atau ketik bacaan Anda.',
      });
      return;
    }

    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';

    const prompt = [
      `Kamu adalah guru Tahsin Al-Qur'an yang teliti, ramah, dan objektif.`,
      `Bandingkan bacaan pengguna dengan ayat rujukan berikut dan berikan evaluasi konstruktif dalam ${langLabel}.`,
      `Surah: ${surahName ?? 'Tidak diketahui'}, Ayat: ${ayahNumber ?? 1}`,
      `Ayat Rujukan (Arab): ${expectedArabic}`,
      expectedTransliteration ? `Transliterasi Rujukan: ${expectedTransliteration}` : '',
      `Transkripsi Bacaan Pengguna: ${transcription}`,
      `Catatan: Jika pengguna memakai teks transkripsi otomatis, nilai kesesuaian huruf/kata, indikasi harokat, serta ingatkan hukum tajwid utama (mad, ghunnah, idgham, ikhfa, iqlab, qalqalah) yang relevan pada ayat tersebut. Bersikap jujur dan jangan terlalu memuji jika banyak kata berbeda.`,
    ].filter(Boolean).join('\n');

    const analysis = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: `Berikan output JSON valid sesuai skema dalam ${langLabel}.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overallScore: { type: 'integer', description: 'Skor keseluruhan 0-100' },
            makhrajScore: { type: 'integer', description: 'Skor makhraj & ketepatan huruf 0-100' },
            tajwidScore: { type: 'integer', description: 'Skor penerapan tajwid 0-100' },
            fluencyScore: { type: 'integer', description: 'Skor kelancaran & harokat 0-100' },
            summary: { type: 'string', description: 'Ringkasan evaluasi singkat 1-2 kalimat' },
            corrections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  segment: { type: 'string', description: 'Potongan kata/huruf Arab' },
                  rule: { type: 'string', description: 'Nama hukum tajwid atau aspek makhraj' },
                  status: { type: 'string', description: 'baik, perlu_perhatian, atau koreksi' },
                  tip: { type: 'string', description: 'Saran perbaikan praktis' },
                },
                required: ['segment', 'rule', 'status', 'tip'],
              },
            },
            nextDrill: { type: 'string', description: 'Satu latihan singkat untuk diulang pengguna' },
          },
          required: ['overallScore', 'makhrajScore', 'tajwidScore', 'fluencyScore', 'summary', 'corrections', 'nextDrill'],
        },
      },
    });

    const raw = (analysis.output_text ?? '').trim();
    const parsed = JSON.parse(raw);

    res.json({
      transcription,
      evaluation: parsed,
    });
  } catch (err) {
    handleGeminiError(res, 'AI Tahsin Error', err, 'Gagal menganalisis bacaan.');
  }
});

// 2. AI Tafhim (Word-by-word root & contextual tafsir insight)
app.post('/api/ai/tafhim', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { arabic, translation, surahName, ayahNumber, question, language } = req.body ?? {};
    if (!arabic || typeof arabic !== 'string') {
      res.status(400).json({ error: 'Teks ayat wajib dikirim.' });
      return;
    }

    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';
    const userQuestion = typeof question === 'string' && question.trim()
      ? question.trim().slice(0, 300)
      : 'Jelaskan kosakata kunci, hikmah utama, dan pengamalan praktis ayat ini.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        `Ayat dari Surah ${surahName ?? ''} ayat ${ayahNumber ?? 1}:`,
        `Arab: ${arabic}`,
        translation ? `Terjemahan: ${translation}` : '',
        `Pertanyaan: ${userQuestion}`,
      ].filter(Boolean).join('\n'),
      system_instruction: `Kamu adalah pendamping tadabbur dan tafhim Al-Qur'an yang merujuk pada pemahaman tafsir mu'tabar secara ringkas, sejuk, dan ilmiah dalam ${langLabel}. Jawab dalam JSON valid sesuai skema.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            coreMessage: { type: 'string', description: 'Inti pesan ayat dalam 2-3 kalimat' },
            vocabulary: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  arabicWord: { type: 'string' },
                  transliteration: { type: 'string' },
                  root: { type: 'string' },
                  meaning: { type: 'string' },
                },
                required: ['arabicWord', 'transliteration', 'root', 'meaning'],
              },
            },
            reflectionPrompt: { type: 'string', description: 'Satu pertanyaan renungan tadabbur pribadi' },
            dailyAction: { type: 'string', description: 'Satu langkah amal sederhana hari ini' },
          },
          required: ['coreMessage', 'vocabulary', 'reflectionPrompt', 'dailyAction'],
        },
      },
    });

    const parsed = JSON.parse((interaction.output_text ?? '').trim());
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, 'AI Tafhim Error', err, 'Gagal memuat penjelasan AI Tafhim.');
  }
});

// 3. AI Arabic Pronunciation TTS (for Ta'lim letters & short phrases)
app.post('/api/ai/tts', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { text, style } = req.body ?? {};
    if (!text || typeof text !== 'string' || text.length > 400) {
      res.status(400).json({ error: 'Teks tidak valid untuk sintesis suara.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: typeof style === 'string' ? style : 'Clear, calm, articulate Arabic pronunciation teacher',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: 'ar-XA', voice: 'Charon' }],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Tidak ada data audio yang dihasilkan.' });
      return;
    }

    res.json({ audioBase64: audio.data, mimeType: 'audio/wav' });
  } catch (err) {
    handleGeminiError(res, 'AI TTS Error', err, 'Gagal menghasilkan audio.');
  }
});

// 4. AI Hadith Explanation
app.post('/api/ai/hadith-explain', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { hadithText, narrator, topic, language } = req.body ?? {};
    if (!hadithText || typeof hadithText !== 'string') {
      res.status(400).json({ error: 'Teks hadits wajib dikirim.' });
      return;
    }

    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Jelaskan secara singkat (maksimal 3 kalimat) hikmah dan konteks pengamalan hadits riwayat ${narrator ?? ''} tentang ${topic ?? ''}: "${hadithText}"`,
      system_instruction: `Berikan penjelasan ringkas, hangat, dan mudah dipahami dalam ${langLabel}.`,
      store: false,
    });

    res.json({ explanation: (interaction.output_text ?? '').trim() });
  } catch (err) {
    handleGeminiError(res, 'AI Hadith Explain Error', err, 'Gagal memuat penjelasan hadits.');
  }
});

// 5. AI Ustadz (Islamic Q&A Forum & Floating Assistant)
app.post('/api/ai/ustadz', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { question, topic, history, language } = req.body ?? {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Pertanyaan wajib diisi.' });
      return;
    }

    const cleanQuestion = question.trim().slice(0, 1000);
    const cleanTopic = typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 60) : 'Umum';
    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';

    const historyLines = Array.isArray(history)
      ? history
          .slice(-6)
          .filter(
            (m): m is { role: string; text: string } =>
              Boolean(m && typeof m.role === 'string' && typeof m.text === 'string' && m.text.trim())
          )
          .map((m) => `${m.role === 'user' ? 'Penanya' : 'AI Ustadz'}: ${m.text.trim().slice(0, 500)}`)
          .join('\n')
      : '';

    const prompt = [
      historyLines ? `Riwayat percakapan sebelumnya:\n${historyLines}\n` : '',
      `Topik: ${cleanTopic}`,
      `Pertanyaan: ${cleanQuestion}`,
      `Berikan jawaban yang hangat, santun, sejuk, objektif, dan terstruktur dalam ${langLabel}.`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: [
        `Kamu adalah asisten Tanya Jawab Islami ("AI Ustadz") di aplikasi iqra+ yang ramah, bijak, dan beradab.`,
        `Selalu jawab dalam ${langLabel} menggunakan format JSON valid sesuai skema.`,
        `Rujuk Al-Qur'an dan hadits shahih yang relevan jika yakin; jika ada perbedaan pendapat ulama (ikhtilaf) sebutkan secara ringkas dan adil tanpa menyalahkan.`,
        `Jangan mengklaim sebagai mufti atau mengeluarkan fatwa mengikat; akhiri pengingat adab bahwa untuk kasus hukum, waris, talak, medis, atau pribadi yang rumit sebaiknya berkonsultasi langsung dengan ulama/ustadz setempat (Wallahu a'lam bish-shawab).`,
      ].join(' '),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string', description: 'Jawaban utama yang jelas, ramah, dan terstruktur (2-4 paragraf singkat)' },
            references: {
              type: 'array',
              items: { type: 'string' },
              description: 'Daftar singkat dalil Al-Qur\'an atau hadits rujukan (maksimal 3 item)',
            },
            followUps: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 saran pertanyaan lanjutan yang relevan',
            },
            note: { type: 'string', description: 'Catatan singkat adab/ikhtilaf atau Wallahu a\'lam' },
          },
          required: ['answer', 'references', 'followUps', 'note'],
        },
      },
    });

    const parsed = JSON.parse((interaction.output_text ?? '').trim());
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, 'AI Ustadz Error', err, 'Gagal memuat jawaban AI Ustadz.');
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // When HMR is disabled in middleware mode (no WS server attached),
    // Vite 8's /@vite/client still invokes transport.connect(...) on boot,
    // causing "WebSocket closed without opened." in the browser console.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return undefined;'
          );
        res.type('application/javascript').send(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  const server = http.createServer(app);
  attachNabrProxy(server);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`iqra+ server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
