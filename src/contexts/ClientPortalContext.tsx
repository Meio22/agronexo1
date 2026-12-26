import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { isContractInForce } from '@/lib/contractInForce';

export interface ClientContract {
  id: string;
  name: string;
  type: string;
  total_value: number | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  delivered_at: string | null;
  organization_id: string | null;
}

interface Ctx {
  loading: boolean;
  userId: string | null;
  userName: string;
  contract: ClientContract | null;
  error: 'unauthenticated' | 'no_contract' | 'wrong_org' | 'expired' | null;
  signOut: () => Promise<void>;
  reload: () => void;
}

const ClientPortalContext = createContext<Ctx | undefined>(undefined);

export const ClientPortalProvider = ({ children }: { children: React.ReactNode }) => {
  const { org } = useAppOrg();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState('');
  const [contract, setContract] = useState<ClientContract | null>(null);
  const [error, setError] = useState<Ctx['error']>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange(() => setReloadKey((k) => k + 1));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) {
        if (!cancelled) {
          setUserId(null);
          setContract(null);
          setError('unauthenticated');
          setLoading(false);
        }
        return;
      }

      const [{ data: link }, { data: profile }] = await Promise.all([
        supabase
          .from('external_users')
          .select('contract_id, is_active')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .maybeSingle(),
        supabase.from('profiles').select('name').eq('user_id', user.id).maybeSingle(),
      ]);

      if (cancelled) return;
      setUserId(user.id);
      setUserName(profile?.name || user.email || '');

      if (!link?.contract_id) {
        setContract(null);
        setError('no_contract');
        setLoading(false);
        return;
      }

      const { data: c } = await supabase
        .from('contracts')
        .select('id, name, type, total_value, start_date, end_date, is_active, delivered_at, organization_id')
        .eq('id', link.contract_id)
        .maybeSingle();

      if (cancelled) return;
      if (!c || !isContractInForce(c)) {
        // Sem leitura do contrato = fora de vigência (o banco só libera contrato vigente)
        setContract(null);
        setError('expired');
      } else if (org && c.organization_id && c.organization_id !== org.id) {
        setContract(null);
        setError('wrong_org');
      } else {
        setContract(c as ClientContract);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [org?.id, reloadKey]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUserId(null);
    setContract(null);
    setError('unauthenticated');
  };

  return (
    <ClientPortalContext.Provider
      value={{ loading, userId, userName, contract, error, signOut, reload: () => setReloadKey((k) => k + 1) }}
    >
      {children}
    </ClientPortalContext.Provider>
  );
};

export function useClientPortal() {
  const ctx = useContext(ClientPortalContext);
  if (!ctx) throw new Error('useClientPortal must be used within ClientPortalProvider');
  return ctx;
}
