// Offline validation for server/entitlements.ts — admin allowlist rules,
// Nabr URL normalization, and credential-safe diagnostics.
import assert from 'node:assert/strict';
import {
  getAdminAllowlist,
  getNabrDiagnostics,
  isAdminIdentity,
  normalizeNabrWsUrl,
  resolveEntitlement,
} from '../server/entitlements';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err instanceof Error ? err.message : err}`);
  }
}

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

const originalFetch = globalThis.fetch;

interface StubAccount {
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  tier?: 'free' | 'pro';
  docReadable?: boolean;
}

function stubFirebase(accounts: Record<string, StubAccount>) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('identitytoolkit.googleapis.com')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { idToken?: string };
      const account = accounts[body.idToken ?? ''];
      if (!account?.uid) return new Response('{}', { status: 400 });
      return Response.json({
        users: [{ localId: account.uid, email: account.email, emailVerified: account.emailVerified }],
      });
    }
    if (url.includes('firestore.googleapis.com')) {
      const token = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? '').replace(
        /^Bearer\s+/i,
        ''
      );
      const account = accounts[token];
      if (!account || account.docReadable === false) return new Response('{}', { status: 403 });
      return Response.json({
        fields: { subscriptionTier: { stringValue: account.tier ?? 'free' } },
      });
    }
    return originalFetch(input as RequestInfo, init);
  }) as typeof fetch;
}

async function main() {
  await check('no allowlist configured denies everyone', () => {
    withEnv({ ADMIN_UIDS: undefined, ADMIN_EMAILS: undefined }, () => {
      assert.equal(getAdminAllowlist().uids.length, 0);
      assert.equal(
        isAdminIdentity({ uid: 'any-uid', email: 'owner@example.com', emailVerified: true }),
        false
      );
    });
  });

  await check('ADMIN_UIDS grants admin without relying on email', () => {
    withEnv({ ADMIN_UIDS: 'uid-admin-1, uid-admin-2', ADMIN_EMAILS: undefined }, () => {
      assert.equal(isAdminIdentity({ uid: 'uid-admin-2', email: null, emailVerified: false }), true);
      assert.equal(isAdminIdentity({ uid: 'uid-other', email: 'x@example.com', emailVerified: true }), false);
    });
  });

  await check('ADMIN_EMAILS only grants when token email is verified', () => {
    withEnv({ ADMIN_UIDS: undefined, ADMIN_EMAILS: 'Owner@IqraPlus.app' }, () => {
      assert.equal(
        isAdminIdentity({ uid: 'u1', email: 'owner@iqraplus.app', emailVerified: true }),
        true
      );
      assert.equal(
        isAdminIdentity({ uid: 'u1', email: 'owner@iqraplus.app', emailVerified: false }),
        false
      );
      assert.equal(isAdminIdentity({ uid: 'u1', email: null, emailVerified: true }), false);
    });
  });

  await check('normalizeNabrWsUrl maps http(s) and rejects other protocols', () => {
    assert.equal(normalizeNabrWsUrl('wss://api.qurani.ai/v2'), 'wss://api.qurani.ai/v2');
    assert.equal(normalizeNabrWsUrl('https://api.qurani.ai/v2'), 'wss://api.qurani.ai/v2');
    assert.equal(normalizeNabrWsUrl('http://localhost:8080/v2'), 'ws://localhost:8080/v2');
    assert.equal(normalizeNabrWsUrl('not a url'), null);
    assert.equal(normalizeNabrWsUrl('ftp://api.qurani.ai/v2'), null);
  });

  await check('diagnostics report configuration flags without leaking credentials', () => {
    withEnv({ NABR_API_KEY: 'super-secret-key', NABR_WS_URL: 'https://api.qurani.ai/v2' }, () => {
      const diag = getNabrDiagnostics();
      assert.equal(diag.configured, true);
      assert.equal(diag.wsUrlConfigured, true);
      assert.equal(diag.wsUrlValid, true);
      assert.equal(JSON.stringify(diag).includes('super-secret-key'), false);
      assert.equal('apiKey' in diag, false);
    });
    withEnv({ NABR_API_KEY: '', NABR_WS_URL: 'ftp://bad' }, () => {
      const diag = getNabrDiagnostics();
      assert.equal(diag.configured, false);
      assert.equal(diag.wsUrlValid, false);
    });
  });

  const accounts: Record<string, StubAccount> = {
    'token-admin-free': { uid: 'admin-uid', email: 'owner@iqraplus.app', emailVerified: true, tier: 'free' },
    'token-admin-unverified': { uid: 'admin-unverified', email: 'owner@iqraplus.app', emailVerified: false, tier: 'free' },
    'token-regular-free': { uid: 'regular-uid', email: 'user@example.com', emailVerified: true, tier: 'free' },
    'token-paid-pro': { uid: 'paid-uid', email: 'paid@example.com', emailVerified: true, tier: 'pro' },
  };
  stubFirebase(accounts);

  await withEnvAsync({ ADMIN_UIDS: 'admin-uid', ADMIN_EMAILS: 'owner@iqraplus.app' }, async () => {
    await check('verified admin on free tier receives admin_pro_access', async () => {
      const ent = await resolveEntitlement('token-admin-free');
      assert.equal(ent.authenticated, true);
      assert.equal(ent.adminProAccess, true);
      assert.equal(ent.proAccess, true);
      assert.equal(ent.proAccessSource, 'admin_testing');
      assert.equal(ent.subscriptionTier, 'free');
    });

    await check('regular free user stays restricted', async () => {
      const ent = await resolveEntitlement('token-regular-free');
      assert.equal(ent.authenticated, true);
      assert.equal(ent.adminProAccess, false);
      assert.equal(ent.proAccess, false);
      assert.equal(ent.proAccessSource, 'none');
    });

    await check('admin email matching requires a verified email claim', async () => {
      const ent = await resolveEntitlement('token-admin-unverified');
      assert.equal(ent.adminProAccess, false);
      assert.equal(ent.proAccess, false);
    });

    await check('paid Pro subscription remains compatible', async () => {
      const ent = await resolveEntitlement('token-paid-pro');
      assert.equal(ent.proAccess, true);
      assert.equal(ent.proAccessSource, 'subscription');
      assert.equal(ent.adminProAccess, false);
    });

    await check('missing or invalid tokens are denied', async () => {
      const missing = await resolveEntitlement('');
      assert.equal(missing.authenticated, false);
      assert.equal(missing.proAccess, false);
      assert.equal(missing.denialReason, 'auth_required');
      const invalid = await resolveEntitlement('token-unknown');
      assert.equal(invalid.authenticated, false);
      assert.equal(invalid.denialReason, 'invalid_token');
    });
  });

  globalThis.fetch = originalFetch;

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

async function withEnvAsync(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    await fn();
  } finally {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

void main();
