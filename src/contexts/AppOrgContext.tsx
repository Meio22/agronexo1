import React, { createContext, useContext, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { FuncoesApp } from '@/lib/appFuncoes';
import { getSlugFromLocation } from "@/lib/appUrl";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export interface AppOrg {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  app_display_name?: string | null;
  app_primary_color?: string | null;
  app_welcome_message?: string | null;
  app_features?: FuncoesApp;
}

interface Ctx {
  org: AppOrg | null;
  slug: string | null;
  loading: boolean;
  error: "not_found" | "no_slug" | "network" | null;
  reload: () => void;
}

const AppOrgContext = createContext<Ctx | undefined>(undefined);

const CACHE_KEY_PREFIX = "member_app_org_cache__";

export const AppOrgProvider = ({ children }: { children: React.ReactNode }) => {
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  const initialSlug = orgSlug ?? getSlugFromLocation();
  const [slug, setSlug] = useState<string | null>(initialSlug);
  const [org, setOrg] = useState<AppOrg | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Ctx["error"]>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const s = orgSlug ?? getSlugFromLocation();
    setSlug(s);

    if (!s) {
      setOrg(null);
      setError("no_slug");
      setLoading(false);
      return;
    }

    // Hydrate from sessionStorage first (instant, then revalidate in background)
    try {
      const cached = sessionStorage.getItem(CACHE_KEY_PREFIX + s);
      if (cached) {
        setOrg(JSON.parse(cached));
        setError(null);
        setLoading(false);
      }
    } catch { /* noop */ }

    (async () => {
      try {
        const res = await fetch(
          `${SUPABASE_URL}/functions/v1/resolve-org-by-slug?slug=${encodeURIComponent(s)}`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            },
          },
        );
        if (cancelled) return;
        if (res.status === 404) {
          setOrg(null);
          setError("not_found");
          try { sessionStorage.removeItem(CACHE_KEY_PREFIX + s); } catch { /* noop */ }
        } else if (!res.ok) {
          setError("network");
        } else {
          const data = (await res.json()) as AppOrg;
          setOrg(data);
          setError(null);
          try { sessionStorage.setItem(CACHE_KEY_PREFIX + s, JSON.stringify(data)); } catch { /* noop */ }
        }
      } catch {
        if (!cancelled) setError("network");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [orgSlug, reloadKey]);

  return (
    <AppOrgContext.Provider value={{ org, slug, loading, error, reload: () => setReloadKey((k) => k + 1) }}>
      {children}
    </AppOrgContext.Provider>
  );
};

export const useAppOrg = () => {
  const ctx = useContext(AppOrgContext);
  if (!ctx) throw new Error("useAppOrg must be used within AppOrgProvider");
  return ctx;
};

/** Same as useAppOrg but returns null outside AppOrgProvider (e.g. /auth). */
export const useAppOrgOptional = () => useContext(AppOrgContext);
