/**
 * Server-side OpenRouter Free client (text & structured JSON).
 * - Strictly uses the free router model `openrouter/free` (never paid fallbacks).
 * - API key stays strictly in server-side `process.env.OPENROUTER_API_KEY`.
 * - Never logs request headers, prompts with PII, or secret values.
 */

import type express from 'express';

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const OPENROUTER_FREE_MODEL = 'openrouter/free';

const DEFAULT_TIMEOUT_MS = 25_000;

export class OpenRouterError extends Error {
  status: number;
  code: string;
  retryAfterSec?: number;

  constructor(message: string, status: number, code: string, retryAfterSec?: number) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterCallOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  jsonMode?: boolean;
}

export function getOpenRouterApiKey(): string {
  return (process.env.OPENROUTER_API_KEY ?? '').trim();
}

export function isOpenRouterConfigured(): boolean {
  return getOpenRouterApiKey().length > 0;
}

export function ensureOpenRouterKey(res: express.Response): boolean {
  if (!isOpenRouterConfigured()) {
    res.status(503).json({
      error:
        'Layanan AI (OpenRouter Free) belum dikonfigurasi. Tambahkan OPENROUTER_API_KEY pada Settings > Secrets atau file environment server.',
      code: 'OPENROUTER_NOT_CONFIGURED',
    });
    return false;
  }
  return true;
}

/**
 * Strip markdown code fences (```json ... ```) and extract the first balanced JSON object.
 */
export function extractJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new OpenRouterError(
      'Respons AI tidak dapat dibaca sebagai format JSON yang valid.',
      502,
      'INVALID_JSON_RESPONSE'
    );
  }
}

export async function callOpenRouterFree(options: OpenRouterCallOptions): Promise<string> {
  const apiKey = getOpenRouterApiKey();
  if (!apiKey) {
    throw new OpenRouterError(
      'OPENROUTER_API_KEY belum dikonfigurasi di server.',
      503,
      'OPENROUTER_NOT_CONFIGURED'
    );
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const appUrl = (process.env.APP_URL ?? '').trim();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'iqra+',
  };
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    headers['HTTP-Referer'] = appUrl;
  }

  const body: Record<string, unknown> = {
    model: OPENROUTER_FREE_MODEL,
    messages: options.messages,
    temperature: options.temperature ?? 0.35,
    max_tokens: options.maxTokens ?? 1024,
  };
  if (options.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const runAttempt = async (): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const retryAfterHeader = response.headers.get('retry-after');
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) || undefined : undefined;

        let upstreamMsg = '';
        try {
          const errJson = (await response.json()) as { error?: { message?: string } };
          if (typeof errJson?.error?.message === 'string') {
            upstreamMsg = errJson.error.message.slice(0, 240);
          }
        } catch {
          // ignore unparseable error body
        }

        if (response.status === 429) {
          throw new OpenRouterError(
            retryAfterSec
              ? `Batas laju OpenRouter Free tercapai (429). Coba lagi dalam sekitar ${retryAfterSec} detik.`
              : 'Batas laju OpenRouter Free sedang tercapai (429). Mohon tunggu sebentar lalu coba kembali.',
            429,
            'RATE_LIMITED',
            retryAfterSec
          );
        }

        if (response.status === 401 || response.status === 403) {
          throw new OpenRouterError(
            'Autentikasi OpenRouter gagal (401/403). Periksa kembali OPENROUTER_API_KEY di panel Settings > Secrets.',
            response.status,
            'OPENROUTER_AUTH_FAILED'
          );
        }

        throw new OpenRouterError(
          upstreamMsg || `Permintaan ke OpenRouter gagal (HTTP ${response.status}).`,
          response.status >= 400 && response.status < 600 ? response.status : 502,
          'OPENROUTER_UPSTREAM_ERROR'
        );
      }

      const data = (await response.json()) as {
        choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[];
      };
      const rawContent = data?.choices?.[0]?.message?.content;
      let text = '';
      if (typeof rawContent === 'string') {
        text = rawContent;
      } else if (Array.isArray(rawContent)) {
        text = rawContent
          .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
          .join('');
      }

      if (!text.trim()) {
        throw new OpenRouterError(
          'OpenRouter Free mengembalikan jawaban kosong. Silakan coba ulangi pertanyaan.',
          502,
          'EMPTY_RESPONSE'
        );
      }

      return text.trim();
    } catch (err) {
      if (err instanceof OpenRouterError) throw err;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        throw new OpenRouterError(
          'Waktu tunggu respons OpenRouter Free habis (timeout). Silakan coba lagi.',
          504,
          'OPENROUTER_TIMEOUT'
        );
      }
      throw new OpenRouterError(
        'Tidak dapat terhubung ke layanan OpenRouter Free saat ini.',
        502,
        'OPENROUTER_NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await runAttempt();
  } catch (err) {
    // Free router occasionally routes to an overloaded/reasoning-truncated model returning empty content.
    // Retry once on the exact same `openrouter/free` model (never a paid model).
    if (err instanceof OpenRouterError && err.code === 'EMPTY_RESPONSE') {
      return await runAttempt();
    }
    throw err;
  }
}

export async function openRouterChatJson<T>(options: Omit<OpenRouterCallOptions, 'jsonMode'>): Promise<T> {
  // Rely on prompt-enforced JSON + extractJsonObject rather than forcing response_format: json_object,
  // because openrouter/free can stall or narrow routing to congested endpoints when response_format is set.
  const raw = await callOpenRouterFree({
    timeoutMs: 30_000,
    ...options,
    jsonMode: false,
  });
  return extractJsonObject<T>(raw);
}

export async function openRouterChatText(options: Omit<OpenRouterCallOptions, 'jsonMode'>): Promise<string> {
  return callOpenRouterFree({ ...options, jsonMode: false });
}

export function handleOpenRouterError(
  res: express.Response,
  label: string,
  err: unknown,
  fallbackMessage: string
): void {
  if (err instanceof OpenRouterError) {
    console.error(`${label}:`, { status: err.status, code: err.code });
    if (err.retryAfterSec) {
      res.setHeader('Retry-After', String(err.retryAfterSec));
    }
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }

  console.error(`${label}:`, { status: 502, code: 'UNKNOWN_ERROR' });
  res.status(502).json({
    error: fallbackMessage,
    code: 'OPENROUTER_ERROR',
  });
}
