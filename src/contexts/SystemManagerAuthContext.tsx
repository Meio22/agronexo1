import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { situacao2fa } from '@/lib/doisFatores';
import type { Session, User } from '@supabase/supabase-js';

interface SystemManagerAuthContextType {
  user: User | null;
  session: Session | null;
  isSystemManager: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string; pendente?: boolean }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SystemManagerAuthContextType | undefined>(undefined);

export const SystemManagerAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isSystemManager, setIsSystemManager] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkRole = useCallback(async (uid: string | undefined) => {
    if (!uid) { setIsSystemManager(false); return false; }
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', uid)
      .eq('role', 'system_manager' as any)
      .maybeSingle();
    const ok = !!data && !error;
    setIsSystemManager(ok);
    return ok;
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setTimeout(() => { checkRole(sess.user.id); }, 0);
      } else {
        setIsSystemManager(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) await checkRole(s.user.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, [checkRole]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message };
    let s;
    try { s = await situacao2fa(); } catch {
      await supabase.auth.signOut();
      return { error: 'Não foi possível verificar seu acesso. Confira sua internet e tente de novo.' };
    }
    // Falta o código: a tela de verificação assume daqui
    if (s.gestor && !s.liberado) return { pendente: true };
    const ok = s.gestor && await checkRole(data.user?.id);
    if (!ok) {
      await supabase.auth.signOut();
      return { error: 'Este usuário não possui acesso de Gestor do Sistema.' };
    }
    return {};
  }, [checkRole]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setIsSystemManager(false);
  }, []);

  return (
    <Ctx.Provider value={{ user, session, isSystemManager, loading, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
};

export const useSystemManagerAuth = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSystemManagerAuth deve ser usado dentro de SystemManagerAuthProvider');
  return ctx;
};
