import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAppOrg } from '@/contexts/AppOrgContext';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

const LEGACY_STORAGE_KEY = 'member_app_session';
const STORAGE_PREFIX = 'member_app_session__';

export interface MemberAppUser {
  id: string;
  name: string;
  cpf: string | null;
  photo_url: string | null;
  organization_id: string;
}

interface Session {
  token: string;
  member: MemberAppUser;
}

interface Ctx {
  member: MemberAppUser | null;
  token: string | null;
  loading: boolean;
  signIn: (cpf: string, password: string) => Promise<{ error?: string }>;
  signOut: () => void;
}

const MemberAppAuthContext = createContext<Ctx | undefined>(undefined);

function storageKey(slug: string | null) {
  return slug ? `${STORAGE_PREFIX}${slug}` : LEGACY_STORAGE_KEY;
}

export const MemberAppAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { org, slug } = useAppOrg();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Load session whenever the resolved slug changes (isolated per cooperative)
  useEffect(() => {
    setLoading(true);
    const key = storageKey(slug);
    let stored = localStorage.getItem(key);

    // One-time migration from legacy unscoped key (only when we know the slug)
    if (!stored && slug) {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        try {
          const parsed = JSON.parse(legacy) as Session;
          if (org && parsed.member?.organization_id === org.id) {
            localStorage.setItem(key, legacy);
            stored = legacy;
          }
        } catch { /* noop */ }
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }

    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Session;
        // If we know the org and the token belongs to a different org, discard it
        if (org && parsed.member?.organization_id && parsed.member.organization_id !== org.id) {
          localStorage.removeItem(key);
          setSession(null);
        } else {
          setSession(parsed);
        }
      } catch {
        localStorage.removeItem(key);
        setSession(null);
      }
    } else {
      setSession(null);
    }
    setLoading(false);
  }, [slug, org?.id]);

  const signIn = useCallback(async (cpf: string, password: string) => {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/member-auth?action=login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ cpf, password, organization_id: org?.id ?? null }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data?.error || 'Erro ao entrar' };
      const s: Session = { token: data.token, member: data.member };
      setSession(s);
      localStorage.setItem(storageKey(slug), JSON.stringify(s));
      return {};
    } catch {
      return { error: 'Erro de conexão' };
    }
  }, [slug, org?.id]);

  const signOut = useCallback(() => {
    setSession(null);
    localStorage.removeItem(storageKey(slug));
  }, [slug]);

  return (
    <MemberAppAuthContext.Provider value={{ member: session?.member ?? null, token: session?.token ?? null, loading, signIn, signOut }}>
      {children}
    </MemberAppAuthContext.Provider>
  );
};

export const useMemberAppAuth = () => {
  const ctx = useContext(MemberAppAuthContext);
  if (!ctx) throw new Error('useMemberAppAuth must be used within MemberAppAuthProvider');
  return ctx;
};
