import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export type SubscriptionTier = 'free' | 'pro';
export type ProAccessSource = 'none' | 'subscription' | 'admin_testing';

/**
 * Server-controlled entitlement computed for every authenticated request.
 * `adminProAccess` is never stored in Firestore and never accepted from a client;
 * it is recomputed from the verified Firebase ID token plus the server-only
 * ADMIN_UIDS / ADMIN_EMAILS allowlist.
 */
export interface Entitlement {
  authenticated: boolean;
  subscriptionTier: SubscriptionTier;
  adminProAccess: boolean;
  proAccess: boolean;
  proAccessSource: ProAccessSource;
  denialReason?: 'auth_required' | 'invalid_token' | 'verification_failed';
}

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

const DEFAULT_NABR_WS_URL = 'wss://api.qurani.ai/v2';

function parseCsvEnv(name: string): string[] {
  return (process.env[name] ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export function getAdminAllowlist(): { uids: string[]; emails: string[] } {
  return {
    uids: parseCsvEnv('ADMIN_UIDS'),
    emails: parseCsvEnv('ADMIN_EMAILS').map((email) => email.toLowerCase()),
  };
}

export function isAdminIdentity(identity: VerifiedFirebaseIdentity): boolean {
  const { uids, emails } = getAdminAllowlist();
  if (uids.includes(identity.uid)) return true;
  // An email only counts when the verified ID token reports it as verified;
  // a bare address in the token payload is never trusted on its own.
  return (
    identity.emailVerified === true &&
    typeof identity.email === 'string' &&
    emails.includes(identity.email.toLowerCase())
  );
}

export async function verifyFirebaseIdToken(idToken: unknown): Promise<
  | { ok: true; identity: VerifiedFirebaseIdentity }
  | { ok: false; reason: 'auth_required' | 'invalid_token' | 'verification_failed' }
> {
  if (typeof idToken !== 'string' || !idToken.trim()) {
    return { ok: false, reason: 'auth_required' };
  }
  try {
    // Identity Toolkit lookup validates the ID token signature, expiry and revocation.
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!authRes.ok) {
      return { ok: false, reason: 'invalid_token' };
    }
    const authData = (await authRes.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const user = authData.users?.[0];
    if (!user?.localId) {
      return { ok: false, reason: 'invalid_token' };
    }
    return {
      ok: true,
      identity: {
        uid: user.localId,
        email: typeof user.email === 'string' ? user.email : null,
        emailVerified: user.emailVerified === true,
      },
    };
  } catch {
    return { ok: false, reason: 'verification_failed' };
  }
}

async function readSubscriptionTier(uid: string, idToken: string): Promise<SubscriptionTier | null> {
  try {
    // Reading users/{uid} with the caller's own token keeps it subject to firestore.rules.
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/users/${encodeURIComponent(uid)}`;
    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!fsRes.ok) return null;
    const docData = (await fsRes.json()) as {
      fields?: { subscriptionTier?: { stringValue?: string } };
    };
    return docData.fields?.subscriptionTier?.stringValue === 'pro' ? 'pro' : 'free';
  } catch {
    return null;
  }
}

const DENIED_ENTITLEMENT: Entitlement = {
  authenticated: false,
  subscriptionTier: 'free',
  adminProAccess: false,
  proAccess: false,
  proAccessSource: 'none',
  denialReason: 'auth_required',
};

export async function resolveEntitlement(idToken: unknown): Promise<Entitlement> {
  const verification = await verifyFirebaseIdToken(idToken);
  if (!verification.ok) {
    return { ...DENIED_ENTITLEMENT, denialReason: verification.reason };
  }

  const { identity } = verification;
  const adminProAccess = isAdminIdentity(identity);
  const tier = (await readSubscriptionTier(identity.uid, idToken as string)) ?? 'free';
  const proAccess = adminProAccess || tier === 'pro';

  return {
    authenticated: true,
    subscriptionTier: tier,
    adminProAccess,
    proAccess,
    proAccessSource: adminProAccess ? 'admin_testing' : tier === 'pro' ? 'subscription' : 'none',
  };
}

export interface NabrConfig {
  configured: boolean;
  apiKey: string;
  wsUrl: string | null;
  wsUrlConfigured: boolean;
  wsUrlValid: boolean;
}

export function normalizeNabrWsUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:') url.protocol = 'wss:';
    else if (url.protocol === 'http:') url.protocol = 'ws:';
    else if (url.protocol !== 'wss:' && url.protocol !== 'ws:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function readNabrConfig(): NabrConfig {
  const apiKey = (process.env.NABR_API_KEY ?? '').trim();
  const rawUrl = (process.env.NABR_WS_URL ?? '').trim();
  const wsUrl = normalizeNabrWsUrl(rawUrl || DEFAULT_NABR_WS_URL);
  return {
    configured: Boolean(apiKey),
    apiKey,
    wsUrl,
    wsUrlConfigured: Boolean(rawUrl),
    wsUrlValid: wsUrl !== null,
  };
}

/** Public-safe Nabr diagnostics: booleans only, never credential values. */
export function getNabrDiagnostics(): {
  configured: boolean;
  wsUrlConfigured: boolean;
  wsUrlValid: boolean;
  protocol: string;
} {
  const config = readNabrConfig();
  return {
    configured: config.configured,
    wsUrlConfigured: config.wsUrlConfigured,
    wsUrlValid: config.wsUrlValid,
    protocol: 'wss-msgpack-v2',
  };
}
