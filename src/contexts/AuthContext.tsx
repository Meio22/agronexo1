
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { EVENTO_2FA } from '@/integrations/supabase/freshFetch';
import { situacao2fa, type Situacao2fa } from '@/lib/doisFatores';

/** livre: pode usar; verificando: perguntando ao servidor; pendente: falta o código; erro: não deu para saber */
export type Etapa2fa = 'livre' | 'verificando' | 'pendente' | 'erro';

/** Muda só quando a pessoa entra de novo; a renovação automática do token mantém a mesma. */
const idDaSessao = (s: Session | null): string | null => {
  if (!s) return null;
  try { return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? s.user.id; } catch { return s.user.id; }
};

interface AuthContextType {
  /** Só existe depois da verificação em duas etapas (quando ela é exigida). */
  user: User | null;
  session: Session | null;
  signUp: (email: string, password: string, metadata?: any) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  loading: boolean;
  etapa2fa: Etapa2fa;
  situacao: Situacao2fa | null;
  /** E-mail da conta, disponível também antes do código. */
  emailDaConta: string | null;
  reverificar2fa: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [etapa2fa, setEtapa2fa] = useState<Etapa2fa>('livre');
  const [situacao, setSituacao] = useState<Situacao2fa | null>(null);
  const sessaoRef = useRef<string | null>(null);

  const reverificar2fa = useCallback(async () => {
    const alvo = sessaoRef.current;
    if (!alvo) return;
    let s: Situacao2fa | null = null;
    try { s = await situacao2fa(); } catch (e) { console.warn('Verificação em duas etapas:', e); }
    if (sessaoRef.current !== alvo) return; // saiu ou trocou de conta enquanto perguntava
    // Queda de internet no meio do uso não derruba quem já estava liberado
    if (!s) return setEtapa2fa((e) => (e === 'livre' ? e : 'erro'));
    setSituacao(s);
    setEtapa2fa(s.liberado ? 'livre' : 'pendente');
  }, []);

  useEffect(() => {
    const f = () => { reverificar2fa(); };
    window.addEventListener(EVENTO_2FA, f);
    return () => window.removeEventListener(EVENTO_2FA, f);
  }, [reverificar2fa]);

  useEffect(() => {
    let isMounted = true;

    // Guarda a sessão e, quando é uma entrada nova, segura o acesso até o servidor dizer se falta o código
    const receber = (s: Session | null) => {
      const id = idDaSessao(s);
      if (id !== sessaoRef.current) {
        sessaoRef.current = id;
        setSituacao(null);
        setEtapa2fa(id ? 'verificando' : 'livre');
        // Fora do aviso de login: chamar o Supabase dentro dele trava a biblioteca
        if (id) setTimeout(reverificar2fa, 0);
      }
      setSession(s);
      setUser(s?.user ?? null);
      setLoading(false);
    };

    // First get the initial session
    const getInitialSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.error('Error getting session:', error);
        }
        
        if (isMounted) {
          console.log('Initial session check:', session?.user?.email || 'no user');
          receber(session);
        }
      } catch (error) {
        console.error('Session check failed:', error);
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    // Configure auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.log('Auth state changed:', event, session?.user?.email || 'no user');
        
        if (isMounted) {
          receber(session);
        }
      }
    );

    getInitialSession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [reverificar2fa]);

  const signUp = async (email: string, password: string, metadata?: any) => {
    try {
      const redirectUrl = `${window.location.origin}/`;
      
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: metadata
        }
      });
      
      return { error };
    } catch (error) {
      console.error('SignUp error:', error);
      return { error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      console.log('Attempting login for:', email);
      
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) {
        console.error('Login error:', error);
      } else {
        console.log('Login successful');
      }
      
      return { error };
    } catch (error) {
      console.error('SignIn error:', error);
      return { error };
    }
  };

  const signOut = async () => {
    try {
      console.log('Attempting logout');
      
      // Attempt to sign out from Supabase first
      const { error } = await supabase.auth.signOut();
      
      if (error && !error.message.includes('Session not found')) {
        console.warn('Logout warning:', error.message);
      } else {
        console.log('Logout successful');
      }
      
      // Clear local state (auth state change listener will handle this, but we do it immediately too)
      setSession(null);
      setUser(null);
      setLoading(false);
    } catch (err) {
      console.warn('Logout error:', err);
      // Still clear state on error
      setSession(null);
      setUser(null);
      setLoading(false);
    }
  };

  const liberado = etapa2fa === 'livre';
  const value = {
    user: liberado ? user : null,
    session: liberado ? session : null,
    etapa2fa,
    situacao,
    emailDaConta: user?.email ?? null,
    reverificar2fa,
    signUp,
    signIn,
    signOut,
    loading: loading || etapa2fa === 'verificando',
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
