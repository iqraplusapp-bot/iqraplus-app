// Client helper for the server-verified Pro entitlement.
// The server is the only source of truth: the browser never decides Pro/admin access.

export type ProAccessSource = 'none' | 'subscription' | 'admin_testing';

export interface ServerEntitlement {
  authenticated: boolean;
  subscriptionTier: 'free' | 'pro';
  adminProAccess: boolean;
  proAccess: boolean;
  proAccessSource: ProAccessSource;
}

export interface AdminNabrDiagnostics {
  nabr: {
    configured: boolean;
    wsUrlConfigured: boolean;
    wsUrlValid: boolean;
    protocol: string;
  };
  adminAllowlistConfigured: boolean;
}

export async function fetchEntitlement(idToken: string): Promise<ServerEntitlement | null> {
  try {
    const res = await fetch('/api/entitlement', {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ServerEntitlement>;
    if (typeof data.proAccess !== 'boolean') return null;
    const source = data.proAccessSource;
    return {
      authenticated: data.authenticated === true,
      subscriptionTier: data.subscriptionTier === 'pro' ? 'pro' : 'free',
      adminProAccess: data.adminProAccess === true,
      proAccess: data.proAccess,
      proAccessSource: source === 'admin_testing' || source === 'subscription' ? source : 'none',
    };
  } catch {
    return null;
  }
}

export async function fetchAdminNabrDiagnostics(
  idToken: string
): Promise<AdminNabrDiagnostics | null> {
  try {
    const res = await fetch('/api/admin/nabr-diagnostics', {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AdminNabrDiagnostics>;
    if (!data.nabr) return null;
    return {
      nabr: {
        configured: data.nabr.configured === true,
        wsUrlConfigured: data.nabr.wsUrlConfigured === true,
        wsUrlValid: data.nabr.wsUrlValid === true,
        protocol: typeof data.nabr.protocol === 'string' ? data.nabr.protocol : 'wss-msgpack-v2',
      },
      adminAllowlistConfigured: data.adminAllowlistConfigured === true,
    };
  } catch {
    return null;
  }
}
