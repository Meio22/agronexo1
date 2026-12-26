import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface PnaeUser {
  id: string;
  nome: string;
  email: string;
  tipo: 'prefeitura' | 'cooperativa' | 'entidade_gestora' | 'orgao_recebedor';
  organization_name: string | null;
  organization_id?: string | null;
  prefeitura_id?: string | null;
  ponto_entrega_id?: string | null;
}

interface PnaeAuthContextType {
  pnaeUser: PnaeUser | null;
  loading: boolean;
  pnaeSignIn: (email: string, senha: string) => Promise<{ error?: string }>;
  pnaeSignOut: () => void;
  isPrefeitura: () => boolean;
  isCooperativa: () => boolean;
  isEntidadeGestora: () => boolean;
  isOrgaoRecebedor: () => boolean;
  isMainAuthBridge: boolean;
}

const PnaeAuthContext = createContext<PnaeAuthContextType | undefined>(undefined);

const STORAGE_KEY = 'pnae_session';

export const PnaeAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [pnaeUser, setPnaeUser] = useState<PnaeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const isMainAuthBridge = false;

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        // sessões antigas sem crachá assinado precisam entrar de novo
        if (parsed?.token) setPnaeUser(parsed); else localStorage.removeItem(STORAGE_KEY);
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    setLoading(false);
  }, []);

  const pnaeSignIn = useCallback(async (email: string, senha: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('pnae-auth', {
        body: { email, senha },
      });

      if (error) {
        try {
          const parsed = JSON.parse(error.message);
          if (parsed?.error) return { error: parsed.error };
        } catch {}
        return { error: 'Erro ao conectar. Tente novamente.' };
      }

      if (data?.error) {
        return { error: data.error };
      }

      if (data?.user) {
        setPnaeUser(data.user);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
        return {};
      }

      return { error: 'Resposta inesperada do servidor' };
    } catch {
      return { error: 'Erro de conexão. Tente novamente.' };
    }
  }, []);

  const pnaeSignOut = useCallback(() => {
    setPnaeUser(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const isPrefeitura = useCallback(() => pnaeUser?.tipo === 'prefeitura', [pnaeUser]);
  const isCooperativa = useCallback(() => pnaeUser?.tipo === 'cooperativa', [pnaeUser]);
  const isEntidadeGestora = useCallback(() => pnaeUser?.tipo === 'entidade_gestora', [pnaeUser]);
  const isOrgaoRecebedor = useCallback(() => pnaeUser?.tipo === 'orgao_recebedor', [pnaeUser]);

  return (
    <PnaeAuthContext.Provider value={{ pnaeUser, loading, pnaeSignIn, pnaeSignOut, isPrefeitura, isCooperativa, isEntidadeGestora, isOrgaoRecebedor, isMainAuthBridge }}>
      {children}
    </PnaeAuthContext.Provider>
  );
};

export const usePnaeAuth = () => {
  const context = useContext(PnaeAuthContext);
  if (!context) throw new Error('usePnaeAuth must be used within PnaeAuthProvider');
  return context;
};
