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
const DEFAULT_JSON_ATTEMPT_TIMEOUT_MS = 28_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 52_000;
const MIN_RETRY_BUDGET_MS = 10_000;
const MAX_RETRY_TOKENS = 4096;

export class OpenRouterError extends Error {
  status: number;
  code: string;
  retryAfterSec?: number;
  finishReason?: string;

  constructor(
    message: string,
    status: number,
    code: string,
    retryAfterSec?: number,
    finishReason?: string
  ) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
    this.finishReason = finishReason;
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
  totalTimeoutMs?: number;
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
 * Remove leaked `<think>...</think>` reasoning blocks emitted inline by some free reasoning models.
 */
export function stripThinkingBlocks(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

/**
 * Strip thinking blocks & markdown code fences (```json ... ```) and extract the first JSON object.
 */
export function extractJsonObject<T>(rawText: string): T {
  const cleaned = stripThinkingBlocks(rawText)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // fall through to INVALID_JSON_RESPONSE
      }
    }
    throw new OpenRouterError(
      'Respons AI tidak dapat dibaca sebagai format JSON yang valid.',
      502,
      'INVALID_JSON_RESPONSE'
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  const perAttemptTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const totalBudgetMs =
    options.totalTimeoutMs ??
    (options.timeoutMs !== undefined && options.timeoutMs < 5_000
      ? options.timeoutMs
      : Math.max(perAttemptTimeoutMs, DEFAULT_TOTAL_TIMEOUT_MS));
  const deadline = Date.now() + totalBudgetMs;

  const baseMaxTokens = Math.max(256, Math.round(options.maxTokens ?? 2048));
  const appUrl = (process.env.APP_URL ?? '').trim();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'iqra+',
  };
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    headers['HTTP-Referer'] = appUrl;
  }

  const runAttempt = async (attemptMaxTokens: number, includeReasoning: boolean): Promise<string> => {
    const remainingMs = deadline - Date.now();
    const attemptTimeoutMs = Math.max(1, Math.min(perAttemptTimeoutMs, remainingMs > 0 ? remainingMs : perAttemptTimeoutMs));

    const body: Record<string, unknown> = {
      model: OPENROUTER_FREE_MODEL,
      messages: options.messages,
      temperature: options.temperature ?? 0.35,
      max_tokens: attemptMaxTokens,
    };
    if (options.jsonMode) {
      body.response_format = { type: 'json_object' };
    }
    if (includeReasoning) {
      // Every current openrouter/free text model supports reasoning; use `effort: 'low'` (safe on
      // mandatory-reasoning models, unlike `enabled: false` / `effort: 'none'`) and exclude thinking
      // trace from the response so it never consumes latency or leaks into JSON parsing.
      body.reasoning = { effort: 'low', exclude: true };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);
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
        error?: { message?: string; code?: number | string };
        choices?: {
          finish_reason?: string | null;
          message?: {
            content?: string | { type?: string; text?: string }[] | null;
          };
        }[];
        usage?: {
          completion_tokens?: number;
          completion_tokens_details?: { reasoning_tokens?: number };
        };
      };

      // OpenRouter can return HTTP 200 with a top-level `error` object on mid-routing failures.
      if (data?.error?.message) {
        throw new OpenRouterError(
          data.error.message.slice(0, 240),
          502,
          'OPENROUTER_UPSTREAM_ERROR'
        );
      }

      const firstChoice = data?.choices?.[0];
      const finishReason = typeof firstChoice?.finish_reason === 'string' ? firstChoice.finish_reason : undefined;
      const rawContent = firstChoice?.message?.content;
      let text = '';
      if (typeof rawContent === 'string') {
        text = rawContent;
      } else if (Array.isArray(rawContent)) {
        text = rawContent
          .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
          .join('');
      }

      const cleanedText = stripThinkingBlocks(text);
      if (!cleanedText) {
        const reasoningTokens = data?.usage?.completion_tokens_details?.reasoning_tokens;
        const completionTokens = data?.usage?.completion_tokens;
        console.warn('OpenRouter empty content:', {
          finishReason: finishReason ?? 'unknown',
          reasoningTokens: typeof reasoningTokens === 'number' ? reasoningTokens : undefined,
          completionTokens: typeof completionTokens === 'number' ? completionTokens : undefined,
        });
        throw new OpenRouterError(
          finishReason === 'length'
            ? 'Respons AI terpotong sebelum selesai karena batas token model gratis. Silakan coba ulangi.'
            : 'OpenRouter Free mengembalikan jawaban kosong. Silakan coba ulangi pertanyaan.',
          502,
          'EMPTY_RESPONSE',
          undefined,
          finishReason
        );
      }

      return cleanedText;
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

  let includeReasoning = true;
  let currentMaxTokens = baseMaxTokens;
  let lastErr: unknown;

  // Up to 3 total attempts strictly on `openrouter/free` (never paid models), bounded by totalBudgetMs.
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await runAttempt(currentMaxTokens, includeReasoning);
    } catch (err) {
      lastErr = err;
      if (!(err instanceof OpenRouterError) || attempt >= maxAttempts) {
        throw err;
      }

      const remainingMs = deadline - Date.now();

      // If a specific routed free provider rejects `reasoning`, retry once without it.
      if (
        err.status === 400 &&
        includeReasoning &&
        /reasoning/i.test(err.message) &&
        remainingMs > 1_000
      ) {
        includeReasoning = false;
        continue;
      }

      // Free router occasionally routes to an overloaded or reasoning-truncated model returning empty content.
      if (err.code === 'EMPTY_RESPONSE' || err.code === 'OPENROUTER_UPSTREAM_ERROR') {
        if (err.status !== 502 && err.status !== 503 && err.status !== 504 && err.code !== 'EMPTY_RESPONSE') {
          throw err;
        }
        // Only abort early if a short explicit timeout budget was exhausted.
        if (totalBudgetMs >= 5_000 && remainingMs < MIN_RETRY_BUDGET_MS) {
          throw err;
        }
        if (err.code === 'EMPTY_RESPONSE' && err.finishReason === 'length') {
          currentMaxTokens = Math.min(MAX_RETRY_TOKENS, Math.max(Math.round(currentMaxTokens * 1.5), 3072));
        }
        if (totalBudgetMs >= 5_000) {
          await sleep(250);
        }
        continue;
      }

      // On timeout, retry once only if enough total deadline remains for a fresh free upstream.
      if (err.code === 'OPENROUTER_TIMEOUT' && remainingMs >= MIN_RETRY_BUDGET_MS) {
        await sleep(200);
        continue;
      }

      throw err;
    }
  }

  throw lastErr;
}

export async function openRouterChatJson<T>(options: Omit<OpenRouterCallOptions, 'jsonMode'>): Promise<T> {
  // Rely on prompt-enforced JSON + extractJsonObject rather than forcing response_format: json_object,
  // because openrouter/free can stall or narrow routing to congested endpoints when response_format is set.
  const raw = await callOpenRouterFree({
    timeoutMs: DEFAULT_JSON_ATTEMPT_TIMEOUT_MS,
    totalTimeoutMs: DEFAULT_TOTAL_TIMEOUT_MS,
    maxTokens: 2048,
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
    console.error(`${label}:`, {
      status: err.status,
      code: err.code,
      ...(err.finishReason ? { finishReason: err.finishReason } : {}),
    });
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
