import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { productsByMember, type LandRow, type MemberExtras, type ProductRow } from '@/lib/memberList';
import { todaySaoPaulo } from '@/lib/contractInForce';

const PAGE = 1000;
/** O Supabase devolve no máximo 1000 linhas por consulta; busca página por página. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    all.push(...rows);
    if (rows.length < PAGE) return all;
  }
}

/** Terra e produtos de cada membro. Produtos = previsão do ano atual + produção dos últimos 12 meses. */
export function useMemberExtras(organizationId: string | null | undefined) {
  const [extras, setExtras] = useState<MemberExtras | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const refetch = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => { setExtras(null); }, [organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    setFailed(false);
    const today = todaySaoPaulo();
    const year = Number(today.slice(0, 4));
    const since = `${year - 1}${today.slice(4)}`.replace('-02-29', '-02-28');
    Promise.all([
      fetchAll<LandRow>((a, b) => supabase.from('land_information')
        .select('member_id, property_name, possession_type, cultivated_area, area_unit, members!inner(organization_id)')
        .eq('members.organization_id', organizationId).order('id').range(a, b)),
      fetchAll<ProductRow>((a, b) => supabase.from('member_production_plan')
        .select('member_id, product_type')
        .eq('organization_id', organizationId).eq('year', year).gt('estimated_quantity', 0).order('id').range(a, b)),
      fetchAll<ProductRow>((a, b) => supabase.from('member_production')
        .select('member_id, product_type, status')
        .eq('organization_id', organizationId).gte('production_date', since).order('id').range(a, b)),
    ]).then(([land, plan, lots]) => {
      if (cancelled) return;
      setExtras({ land: new Map(land.map((l) => [l.member_id, l])), products: productsByMember([...plan, ...lots]) });
    }).catch((e) => {
      console.error('[useMemberExtras]', e);
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [organizationId, version]);

  return { extras, failed, refetch };
}
