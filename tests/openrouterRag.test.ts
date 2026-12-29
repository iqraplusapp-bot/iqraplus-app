import assert from 'node:assert/strict';
import {
  OPENROUTER_FREE_MODEL,
  OpenRouterError,
  callOpenRouterFree,
  extractJsonObject,
  openRouterChatJson,
} from '../server/openrouter.ts';
import {
  isSafeHttpsUrl,
  retrieveIslamicReferences,
  stripHtml,
} from '../server/islamicRag.ts';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error('     ', err instanceof Error ? err.message : err);
  }
}

function withEnv(overrides: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = process.env[key];
    if (overrides[key] === undefined) delete process.env[key];
    else process.env[key] = overrides[key];
  }
  const restore = () => {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  };
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).finally === 'function') {
      return (res as Promise<void>).finally(restore);
    }
    restore();
    return res;
  } catch (err) {
    restore();
    throw err;
  }
}

const originalFetch = globalThis.fetch;

async function withMockFetch(mock: typeof globalThis.fetch, fn: () => Promise<void>) {
  globalThis.fetch = mock;
  try {
    await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- 1. JSON Extraction ---
await test('extractJsonObject parses plain JSON', () => {
  const parsed = extractJsonObject<{ answer: string }>('{"answer":"Assalamualaikum"}');
  assert.equal(parsed.answer, 'Assalamualaikum');
});

await test('extractJsonObject strips markdown code fences', () => {
  const parsed = extractJsonObject<{ ok: boolean }>('```json\n{"ok":true}\n```');
  assert.equal(parsed.ok, true);
});

await test('extractJsonObject extracts embedded JSON object', () => {
  const parsed = extractJsonObject<{ count: number }>('Berikut hasilnya: {"count": 3} semoga membantu.');
  assert.equal(parsed.count, 3);
});

await test('extractJsonObject throws OpenRouterError 502 on invalid JSON', () => {
  assert.throws(
    () => extractJsonObject('tidak ada json di sini'),
    (err: unknown) => err instanceof OpenRouterError && err.status === 502 && err.code === 'INVALID_JSON_RESPONSE'
  );
});

// --- 2. OpenRouter Free Client ---
await test('callOpenRouterFree returns 503 when OPENROUTER_API_KEY is missing', async () => {
  await withEnv({ OPENROUTER_API_KEY: undefined }, async () => {
    await assert.rejects(
      () => callOpenRouterFree({ messages: [{ role: 'user', content: 'halo' }] }),
      (err: unknown) => err instanceof OpenRouterError && err.status === 503 && err.code === 'OPENROUTER_NOT_CONFIGURED'
    );
  });
});

await test('callOpenRouterFree enforces model=openrouter/free and parses response', async () => {
  let capturedBody: Record<string, unknown> | null = null;
  let capturedAuth = '';
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Waalaikumussalam' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const text = await callOpenRouterFree({ messages: [{ role: 'user', content: 'salam' }] });
      assert.equal(text, 'Waalaikumussalam');
      assert.equal(capturedAuth, 'Bearer test-placeholder-not-real');
      assert.equal(capturedBody?.model, OPENROUTER_FREE_MODEL);
      assert.equal(capturedBody?.model, 'openrouter/free');
    });
  });
});

await test('callOpenRouterFree handles HTTP 429 with Retry-After', async () => {
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async () => {
      return new Response(JSON.stringify({ error: { message: 'rate limit' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '12' },
      });
    }, async () => {
      await assert.rejects(
        () => callOpenRouterFree({ messages: [{ role: 'user', content: 'test' }] }),
        (err: unknown) =>
          err instanceof OpenRouterError &&
          err.status === 429 &&
          err.code === 'RATE_LIMITED' &&
          err.retryAfterSec === 12
      );
    });
  });
});

await test('callOpenRouterFree handles HTTP 401 cleanly', async () => {
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async () => {
      return new Response(JSON.stringify({ error: { message: 'unauthorized' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }, async () => {
      await assert.rejects(
        () => callOpenRouterFree({ messages: [{ role: 'user', content: 'test' }] }),
        (err: unknown) =>
          err instanceof OpenRouterError &&
          err.status === 401 &&
          err.code === 'OPENROUTER_AUTH_FAILED'
      );
    });
  });
});

await test('callOpenRouterFree handles request timeout (504)', async () => {
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const e = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        });
      });
    }, async () => {
      await assert.rejects(
        () => callOpenRouterFree({ messages: [{ role: 'user', content: 'slow' }], timeoutMs: 25 }),
        (err: unknown) =>
          err instanceof OpenRouterError &&
          err.status === 504 &&
          err.code === 'OPENROUTER_TIMEOUT'
      );
    });
  });
});

await test('openRouterChatJson omits response_format and parses markdown-fenced JSON', async () => {
  let hadFormat = true;
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      assert.equal(body.model, 'openrouter/free');
      hadFormat = Boolean(body.response_format);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '```json\n{"ok":true}\n```' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const result = await openRouterChatJson<{ ok: boolean }>({
        messages: [{ role: 'user', content: 'json' }],
      });
      assert.equal(hadFormat, false);
      assert.equal(result.ok, true);
    });
  });
});

await test('callOpenRouterFree retries once on EMPTY_RESPONSE using openrouter/free', async () => {
  let calls = 0;
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      calls += 1;
      const body = JSON.parse(String(init?.body ?? '{}'));
      assert.equal(body.model, 'openrouter/free');
      if (calls === 1) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '' } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Berhasil pada percobaan kedua' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const text = await callOpenRouterFree({ messages: [{ role: 'user', content: 'retry' }] });
      assert.equal(calls, 2);
      assert.equal(text, 'Berhasil pada percobaan kedua');
    });
  });
});

await test('callOpenRouterFree sends reasoning effort=low+exclude and strips think blocks', async () => {
  let capturedReasoning: Record<string, unknown> | undefined;
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      capturedReasoning = body.reasoning;
      assert.equal(body.model, 'openrouter/free');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '<think>planning json...</think>```json\n{"coreMessage":"Ringkas"}\n```',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const parsed = await openRouterChatJson<{ coreMessage: string }>({
        messages: [{ role: 'user', content: 'tafhim' }],
      });
      assert.deepEqual(capturedReasoning, { effort: 'low', exclude: true });
      assert.equal(parsed.coreMessage, 'Ringkas');
    });
  });
});

await test('callOpenRouterFree increases max_tokens on finish_reason=length empty response', async () => {
  const tokenBudgets: number[] = [];
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      tokenBudgets.push(body.max_tokens);
      assert.equal(body.model, 'openrouter/free');
      if (tokenBudgets.length === 1) {
        return new Response(
          JSON.stringify({
            choices: [{ finish_reason: 'length', message: { content: '<think>still thinking' } }],
            usage: { completion_tokens: 1000, completion_tokens_details: { reasoning_tokens: 1000 } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const text = await callOpenRouterFree({
        messages: [{ role: 'user', content: 'length' }],
        maxTokens: 1000,
      });
      assert.equal(text, '{"ok":true}');
      assert.equal(tokenBudgets.length, 2);
      assert.ok(tokenBudgets[1] > tokenBudgets[0], `expected higher retry max_tokens, got ${tokenBudgets.join(' -> ')}`);
    });
  });
});

await test('callOpenRouterFree retries without reasoning if provider rejects reasoning param with 400', async () => {
  const hadReasoning: boolean[] = [];
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      hadReasoning.push(Boolean(body.reasoning));
      if (hadReasoning.length === 1) {
        return new Response(
          JSON.stringify({ error: { message: 'Unsupported parameter: reasoning' } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'OK tanpa reasoning' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const text = await callOpenRouterFree({ messages: [{ role: 'user', content: 'test' }] });
      assert.deepEqual(hadReasoning, [true, false]);
      assert.equal(text, 'OK tanpa reasoning');
    });
  });
});

await test('callOpenRouterFree retries HTTP 200 inline error payload', async () => {
  let calls = 0;
  await withEnv({ OPENROUTER_API_KEY: 'test-placeholder-not-real' }, async () => {
    await withMockFetch(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(
          JSON.stringify({ error: { message: 'Upstream provider error', code: 502 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Pulih' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }, async () => {
      const text = await callOpenRouterFree({ messages: [{ role: 'user', content: 'inline-err' }] });
      assert.equal(calls, 2);
      assert.equal(text, 'Pulih');
    });
  });
});

// --- 3. Islamic RAG Security Helpers ---
await test('stripHtml removes scripts, styles, and tags safely', () => {
  const dirty = '<style>body{color:red}</style><script>alert(1)</script><p>Sabar &amp; <b>Sholat</b></p>';
  assert.equal(stripHtml(dirty), 'Sabar & Sholat');
});

await test('isSafeHttpsUrl blocks non-HTTPS, loopback, private, and metadata URLs', () => {
  assert.equal(isSafeHttpsUrl('https://api.islamic.app/search'), true);
  assert.equal(isSafeHttpsUrl('https://quran.com/1/1'), true);
  assert.equal(isSafeHttpsUrl('http://api.islamic.app/search'), false);
  assert.equal(isSafeHttpsUrl('https://localhost/api'), false);
  assert.equal(isSafeHttpsUrl('https://127.0.0.1/api'), false);
  assert.equal(isSafeHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeHttpsUrl('https://10.0.0.1/api'), false);
  assert.equal(isSafeHttpsUrl('https://192.168.1.5/api'), false);
  assert.equal(isSafeHttpsUrl('https://172.16.0.10/api'), false);
  assert.equal(isSafeHttpsUrl('not-a-url'), false);
});

// --- 4. Live RAG Retrieval Test (public Quran Foundation + Kemenag RI) ---
await test('retrieveIslamicReferences returns live Quran Foundation / Kemenag sources without HTML tags', async () => {
  const rag = await retrieveIslamicReferences('bagaimana cara bersabar dalam islam', 'id');
  assert.equal(rag.hasSufficientReferences, true, 'expected at least 1 verified source');
  assert.ok(rag.verifiedSources.length >= 1, 'verifiedSources must be non-empty');
  assert.ok(
    rag.providersUsed.includes('quran_foundation'),
    `expected quran_foundation in ${rag.providersUsed.join(', ')}`
  );
  for (const s of rag.verifiedSources) {
    assert.ok(!/<\/?[a-z][\s\S]*>/i.test(s.excerpt), `HTML tag leaked in excerpt: ${s.excerpt}`);
    assert.ok(s.citation.length > 0, 'citation must be non-empty');
  }
  console.log(`      Retrieved ${rag.verifiedSources.length} verified sources from [${rag.providersUsed.join(', ')}]`);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
