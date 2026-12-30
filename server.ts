import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import WebSocket, { WebSocketServer } from 'ws';
import { encode as msgpackEncode, decode as msgpackDecode } from '@msgpack/msgpack';
import {
  OPENROUTER_FREE_MODEL,
  ensureOpenRouterKey,
  handleOpenRouterError,
  isOpenRouterConfigured,
  openRouterChatJson,
  openRouterChatText,
} from './server/openrouter.js';
import { retrieveIslamicReferences } from './server/islamicRag.js';
import { isValidArabicRootQuery, lookupQuranRootStats } from './server/quranRootIndex.js';
import {
  GEMINI_TAHSIN_MODEL,
  GeminiTahsinError,
  analyzeRecitationWithGemini,
  isGeminiConfigured,
  normalizeAudioMime,
} from './server/geminiTahsin.js';
import {
  GeminiTutorError,
  generateGeminiTutorCoaching,
  validateTutorVoiceRequest,
} from './server/geminiTutor.js';

dotenv.config();

const firebaseConfigJson = JSON.parse(
  fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'firebase-applet-config.json'), 'utf8')
) as { projectId: string; apiKey: string; firestoreDatabaseId: string };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'iqra+' });
});

// AI provider health status (never exposes any secret value)
app.get('/api/ai/status', (_req, res) => {
  res.json({
    provider: 'openrouter',
    model: OPENROUTER_FREE_MODEL,
    openrouterConfigured: isOpenRouterConfigured(),
    geminiConfigured: isGeminiConfigured(),
    geminiTahsinModel: GEMINI_TAHSIN_MODEL,
    rag: {
      quranFoundationPublic: true,
      kemenagTafsir: true,
      kalimatConfigured: Boolean(process.env.KALIMAT_API_KEY?.trim()),
      islamicAppConfigured: Boolean(process.env.ISLAMIC_APP_API_URL?.trim()),
    },
    ttsLegacyGeminiEnabled: false,
    ttsLegacyGeminiConfigured: false,
  });
});

// Qur'an Root Concordance & Diverse Morphology Index (cached from mustafa0x/quran-morphology)
app.get('/api/quran/root-stats', async (req, res) => {
  const rawRoot = typeof req.query.root === 'string' ? req.query.root.trim() : '';
  if (!isValidArabicRootQuery(rawRoot)) {
    res.status(400).json({ error: 'Parameter akar kata Arab tidak valid.' });
    return;
  }
  try {
    const stats = await lookupQuranRootStats(rawRoot);
    if (!stats) {
      res.status(404).json({ error: 'Akar kata tidak ditemukan dalam korpus Al-Qur\'an.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(stats);
  } catch (err) {
    console.error('Root Stats Error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Gagal memuat indeks morfologi Al-Qur\'an. Coba lagi.' });
  }
});

// Real-time / post-take Gemini AI Tahsin Coach (server-side audio multimodal analysis)
app.post('/api/ai/tahsin', async (req, res) => {
  try {
    const { audioBase64, mimeType, arabicText, surahName, ayahNumber, language, mode } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || audioBase64.length < 200) {
      res.status(400).json({ error: 'Rekaman audio terlalu pendek atau tidak valid.' });
      return;
    }
    // Cap decoded audio size at ~8 MB (base64 length <= ~11M chars)
    if (audioBase64.length > 11_000_000) {
      res.status(413).json({ error: 'Ukuran rekaman audio terlalu besar (maksimal 8 MB).' });
      return;
    }
    const cleanBase64 = audioBase64.replace(/^data:audio\/[^;]+(?:;[^,]+)*;base64,/i, '').trim();
    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
      res.status(400).json({ error: 'Format base64 audio tidak valid.' });
      return;
    }

    const normalizedMime = typeof mimeType === 'string' ? normalizeAudioMime(mimeType) : null;
    if (!normalizedMime) {
      res.status(400).json({ error: 'Format MIME audio tidak didukung.' });
      return;
    }

    if (typeof arabicText !== 'string' || !arabicText.trim()) {
      res.status(400).json({ error: 'Teks ayat acuan wajib dikirim.' });
      return;
    }

    const langCode: 'id' | 'en' | 'ar' =
      language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'id';
    const safeMode: 'live_chunk' | 'final_take' =
      mode === 'live_chunk' ? 'live_chunk' : 'final_take';

    const feedback = await analyzeRecitationWithGemini({
      audioBase64: cleanBase64.replace(/\s+/g, ''),
      mimeType: normalizedMime,
      arabicText: arabicText.trim().slice(0, 2000),
      surahName: typeof surahName === 'string' && surahName.trim() ? surahName.trim().slice(0, 80) : 'Al-Qur\'an',
      ayahNumber: Math.max(1, Math.min(286, Number(ayahNumber) || 1)),
      language: langCode,
      mode: safeMode,
    });

    res.json(feedback);
  } catch (err) {
    if (err instanceof GeminiTahsinError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error('Gemini Tahsin Error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Gagal menganalisis bacaan dengan AI Tahsin Coach.',
      code: 'GEMINI_TAHSIN_ERROR',
    });
  }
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

// 1. AI Tafhim (Word-by-word root & contextual tafsir insight via OpenRouter Free)
app.post('/api/ai/tafhim', async (req, res) => {
  if (!ensureOpenRouterKey(res)) return;

  try {
    const { arabic, translation, surahName, ayahNumber, question, language } = req.body ?? {};
    if (!arabic || typeof arabic !== 'string') {
      res.status(400).json({ error: 'Teks ayat wajib dikirim.' });
      return;
    }

    const safeArabic = arabic.trim().slice(0, 2000);
    const safeTranslation = typeof translation === 'string' ? translation.trim().slice(0, 1500) : '';
    const safeSurah = typeof surahName === 'string' ? surahName.trim().slice(0, 80) : '';
    const safeAyah = Math.max(1, Math.min(286, Number(ayahNumber) || 1));
    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';
    const userQuestion = typeof question === 'string' && question.trim()
      ? question.trim().slice(0, 300)
      : 'Jelaskan kosakata kunci, hikmah utama, dan pengamalan praktis ayat ini.';

    const parsed = await openRouterChatJson<{
      coreMessage?: string;
      vocabulary?: { arabicWord: string; transliteration: string; root: string; meaning: string }[];
      reflectionPrompt?: string;
      dailyAction?: string;
    }>({
      messages: [
        {
          role: 'system',
          content: [
            `Kamu adalah pendamping tadabbur dan tafhim Al-Qur'an di aplikasi iqra+ yang merujuk pada pemahaman tafsir mu'tabar secara ringkas, sejuk, dan ilmiah dalam ${langLabel}.`,
            `JANGAN pernah mengubah teks Arab Al-Qur'an. Salin persis dari input jika mengutipnya.`,
            `Balas HANYA dengan JSON valid (tanpa markdown fence) dengan struktur:`,
            `{"coreMessage":"string (2-3 kalimat ringkas)","vocabulary":[{"arabicWord":"string","transliteration":"string","root":"string","meaning":"string"}],"reflectionPrompt":"string","dailyAction":"string"}`,
            `Pilih maksimal 5-8 kata kunci penting agar respons ringkas dan akurat.`,
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `Ayat dari Surah ${safeSurah} ayat ${safeAyah}:`,
            `Arab: ${safeArabic}`,
            safeTranslation ? `Terjemahan: ${safeTranslation}` : '',
            `Pertanyaan: ${userQuestion}`,
          ].filter(Boolean).join('\n'),
        },
      ],
      temperature: 0.3,
      maxTokens: 2400,
      timeoutMs: 28_000,
      totalTimeoutMs: 52_000,
    });

    const safeVocab = Array.isArray(parsed.vocabulary)
      ? parsed.vocabulary
          .filter(
            (item): item is { arabicWord: string; transliteration: string; root: string; meaning: string } =>
              Boolean(item && typeof item === 'object' && typeof item.arabicWord === 'string')
          )
          .slice(0, 12)
          .map((item) => ({
            arabicWord: item.arabicWord.slice(0, 80),
            transliteration: typeof item.transliteration === 'string' ? item.transliteration.slice(0, 100) : '',
            root: typeof item.root === 'string' ? item.root.slice(0, 60) : '',
            meaning: typeof item.meaning === 'string' ? item.meaning.slice(0, 200) : '',
          }))
      : [];

    res.json({
      coreMessage: typeof parsed.coreMessage === 'string' ? parsed.coreMessage : '',
      vocabulary: safeVocab,
      reflectionPrompt: typeof parsed.reflectionPrompt === 'string' ? parsed.reflectionPrompt : '',
      dailyAction: typeof parsed.dailyAction === 'string' ? parsed.dailyAction : '',
    });
  } catch (err) {
    handleOpenRouterError(res, 'AI Tafhim Error', err, 'Gagal memuat penjelasan AI Tafhim.');
  }
});

// 3. Legacy Gemini TTS endpoint (disabled — frontend uses verified Qari CDN audio with browser speech fallback)
app.post('/api/ai/tts', (_req, res) => {
  res.status(410).json({
    error: 'Endpoint TTS Gemini lama telah dinonaktifkan. Audio Al-Qur\'an diputar langsung melalui CDN Qari terverifikasi.',
    disabled: true,
  });
});

// 4. AI Hadith Explanation (via OpenRouter Free)
app.post('/api/ai/hadith-explain', async (req, res) => {
  if (!ensureOpenRouterKey(res)) return;

  try {
    const { hadithText, narrator, topic, language } = req.body ?? {};
    if (!hadithText || typeof hadithText !== 'string') {
      res.status(400).json({ error: 'Teks hadits wajib dikirim.' });
      return;
    }

    const safeText = hadithText.trim().slice(0, 1500);
    const safeNarrator = typeof narrator === 'string' ? narrator.trim().slice(0, 100) : '';
    const safeTopic = typeof topic === 'string' ? topic.trim().slice(0, 100) : '';
    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';

    const explanation = await openRouterChatText({
      messages: [
        {
          role: 'system',
          content: `Berikan penjelasan ringkas, hangat, dan mudah dipahami dalam ${langLabel}. Jangan mengarang ayat atau hadits baru.`,
        },
        {
          role: 'user',
          content: `Jelaskan secara singkat (maksimal 3 kalimat) hikmah dan konteks pengamalan hadits riwayat ${safeNarrator} tentang ${safeTopic}: "${safeText}"`,
        },
      ],
      temperature: 0.3,
      maxTokens: 700,
    });

    res.json({ explanation });
  } catch (err) {
    handleOpenRouterError(res, 'AI Hadith Explain Error', err, 'Gagal memuat penjelasan hadits.');
  }
});

// 5. AI Tutor for Quran Lab TajweedFormer post-take flags (strictly NPL-1.3 compliant, via OpenRouter Free)
app.post('/api/ai/tutor', async (req, res) => {
  if (!ensureOpenRouterKey(res)) return;

  try {
    const { surahName, surahNumber, ayahNumber, language, flagsSummary } = req.body ?? {};
    if (typeof flagsSummary !== 'string' || !flagsSummary.trim()) {
      res.status(400).json({ error: 'Ringkasan hasil mesin TajweedFormer wajib dikirim.' });
      return;
    }

    const safeSurahName = typeof surahName === 'string' ? surahName.trim().slice(0, 80) : `Surah ${Number(surahNumber) || 1}`;
    const safeSurahNum = Math.max(1, Math.min(114, Number(surahNumber) || 1));
    const safeAyahNum = Math.max(1, Math.min(286, Number(ayahNumber) || 1));
    const safeFlags = flagsSummary.trim().slice(0, 2500);
    const langLabel = language === 'ar' ? 'Arabic (العربية)' : language === 'en' ? 'English' : 'Bahasa Indonesia';

    const systemInstruction = [
      `You are a warm, calm, concise Quran practice tutor helping a learner understand the post-take output produced by Quran Lab's calibrated TajweedFormer feedback engine.`,
      `CRITICAL RULES:`,
      `1. ONLY explain the exact flags provided in the prompt. NEVER invent new mistakes, NEVER claim a different word was wrong, and NEVER re-evaluate or override the engine's output.`,
      `2. NEVER use wording that sounds like a religious ruling (no "haram", "invalid", "sinful", "wrong recitation verdict"). Frame each point gently as "may need another look" / "perlu dicek kembali".`,
      `3. If no spots were flagged, warmly encourage the learner and suggest one gentle practice habit (e.g., calm breath control or listening to a reciter).`,
      `4. Keep the response concise (3-5 short sentences + 1 practical practice tip) in ${langLabel}.`,
      `5. Do not mention internal LLR numbers in the final advice; translate them into plain learner-friendly articulation advice.`,
    ].join('\n');

    const explanation = await openRouterChatText({
      messages: [
        { role: 'system', content: systemInstruction },
        {
          role: 'user',
          content: [
            `Surah: ${safeSurahName} (${safeSurahNum}), Ayah: ${safeAyahNum}`,
            `Post-take flags from TajweedFormer documented engine (strict preset, validated checks only):`,
            safeFlags,
            ``,
            `Please give calm, encouraging coaching tips in ${langLabel} based strictly on the list above.`,
          ].join('\n'),
        },
      ],
      temperature: 0.3,
      maxTokens: 900,
    });

    res.json({ explanation, provider: 'openrouter/free' });
  } catch (err) {
    handleOpenRouterError(res, 'AI Tutor Error', err, 'Gagal memuat penjelasan tutor AI.');
  }
});

// 5b. Gemini Voice Tutor for structured, confirmed TajweedFormer assessment events only
app.post('/api/ai/tutor-voice', async (req, res) => {
  const validated = validateTutorVoiceRequest(req.body);
  if (!validated) {
    res.status(400).json({
      error: 'Payload structured assessment event tidak valid.',
      code: 'INVALID_TUTOR_EVENT',
    });
    return;
  }

  try {
    const result = await generateGeminiTutorCoaching(validated);
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiTutorError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error('Gemini Tutor Voice Error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Gemini Voice Tutor sementara tidak tersedia.',
      code: 'GEMINI_TUTOR_ERROR',
    });
  }
});

// 6. AI Ustadz (RAG-grounded Islamic Q&A via Quran Foundation + Kemenag + optional Kalimat/Islamic.app + OpenRouter Free)
app.post('/api/ai/ustadz', async (req, res) => {
  if (!ensureOpenRouterKey(res)) return;

  try {
    const { question, topic, history, language } = req.body ?? {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Pertanyaan wajib diisi.' });
      return;
    }

    const cleanQuestion = question.trim().slice(0, 1000);
    const cleanTopic = typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 60) : 'Umum';
    const langCode = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'id';
    const langLabel = langCode === 'ar' ? 'Arabic (العربية)' : langCode === 'en' ? 'English' : 'Bahasa Indonesia';

    // Step 1: Retrieve verified Islamic references BEFORE generating any answer
    const rag = await retrieveIslamicReferences(cleanQuestion, langCode);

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

    const systemInstruction = [
      `Kamu adalah asisten Tanya Jawab Islami ("AI Ustadz") di aplikasi iqra+ yang ramah, bijak, dan beradab.`,
      `Gunakan ${langLabel} sebagai bahasa utama jawaban.`,
      `ATURAN KETAT BERBASIS REFERENSI (RAG):`,
      `1. HANYA gunakan ayat Al-Qur'an, tafsir, dan rujukan yang BENAR-BENAR ada pada blok "REFERENSI TERVERIFIKASI" di bawah.`,
      `2. DILARANG mengarang nomor ayat, teks Arab ayat, nomor hadits, atau perawi yang tidak tercantum di referensi.`,
      `3. JANGAN mengubah teks Arab Al-Qur'an; salin persis jika dikutip.`,
      `4. Cantumkan hanya referensi yang benar-benar ditemukan pada array "references".`,
      `5. Jika terdapat perbedaan pendapat ulama (ikhtilaf), jelaskan secara proporsional dan adil tanpa menyalahkan.`,
      `6. Jika referensi yang ditemukan tidak memadai untuk menjawab pertanyaan secara pasti, sampaikan keterbatasannya secara jujur.`,
      `7. Jangan mengklaim sebagai mufti atau mengeluarkan fatwa mengikat; ingatkan untuk berkonsultasi dengan ulama/ustadz setempat untuk kasus hukum, waris, talak, medis, atau pribadi yang rumit (Wallahu a'lam bish-shawab).`,
      `Balas HANYA dengan JSON valid (tanpa markdown fence) dengan struktur:`,
      `{"answer":"string (2-4 paragraf singkat)","references":["string"],"followUps":["string","string"],"note":"string"}`,
    ].join('\n');

    const prompt = [
      `REFERENSI TERVERIFIKASI (${rag.hasSufficientReferences ? `sumber: ${rag.providersUsed.join(', ')}` : 'tidak mencukupi'}):`,
      rag.contextBlock,
      ``,
      historyLines ? `Riwayat percakapan sebelumnya:\n${historyLines}\n` : '',
      `Topik: ${cleanTopic}`,
      `Pertanyaan: ${cleanQuestion}`,
      rag.hasSufficientReferences
        ? `Susun jawaban dalam ${langLabel} berdasarkan referensi terverifikasi di atas.`
        : `Referensi otomatis belum mencukupi untuk pertanyaan ini. Sampaikan keterbatasan referensi secara jujur dalam ${langLabel} tanpa mengarang dalil, dan berikan arahan umum yang aman serta anjuran merujuk ustadz/kitab terpercaya.`,
    ]
      .filter(Boolean)
      .join('\n');

    const parsed = await openRouterChatJson<{
      answer?: string;
      references?: string[];
      followUps?: string[];
      note?: string;
    }>({
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
      temperature: 0.25,
      maxTokens: 1100,
    });

    const verifiedCitations = rag.verifiedSources.map((s) => s.citation);

    res.json({
      answer: typeof parsed.answer === 'string' ? parsed.answer : '',
      // Strictly return only verified citations actually retrieved by RAG (zero fabricated refs)
      references: verifiedCitations.slice(0, 5),
      followUps: Array.isArray(parsed.followUps)
        ? parsed.followUps.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 3)
        : [],
      note:
        typeof parsed.note === 'string' && parsed.note.trim()
          ? parsed.note
          : rag.hasSufficientReferences
            ? "Wallahu a'lam bish-shawab. Untuk persoalan hukum pribadi yang spesifik, silakan berkonsultasi dengan ustadz/ulama setempat."
            : "Referensi otomatis untuk pertanyaan ini terbatas. Wallahu a'lam bish-shawab — silakan merujuk kitab tafsir/hadits atau ustadz terpercaya.",
      sources: rag.verifiedSources.map((s) => ({
        provider: s.provider,
        title: s.title,
        citation: s.citation,
        url: s.url,
      })),
      ragStatus: rag.hasSufficientReferences ? 'grounded' : 'insufficient_references',
    });
  } catch (err) {
    handleOpenRouterError(res, 'AI Ustadz Error', err, 'Gagal memuat jawaban AI Ustadz.');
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
