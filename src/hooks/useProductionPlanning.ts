import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { fetchAll } from '@/lib/fetchAll';
import type { PlanCell, PlanMember, PlanProduct, PlanRow } from '@/lib/productionPlan';

interface PlanData { rows: PlanRow[]; members: PlanMember[]; products: PlanProduct[]; for: string }

/** Previsão do ano, com os membros e produtos da cooperativa para montar e conferir linhas. */
export function useProductionPlanning(year: number) {
  const organizationId = useOrganizationId();
  const [data, setData] = useState<PlanData | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = `${organizationId}|${year}`;

  const load = useCallback(async (): Promise<PlanData | null> => {
    if (!organizationId) return null;
    const [rows, members, products] = await Promise.all([
      fetchAll<PlanRow>((a, b) => supabase.from('member_production_plan')
        .select('member_id, product_type, month, estimated_quantity, unit')
        .eq('organization_id', organizationId).eq('year', year).order('id').range(a, b)),
      fetchAll<PlanMember>((a, b) => supabase.from('members')
        .select('id, name, registration_number, status')
        .eq('organization_id', organizationId).order('name').order('id').range(a, b)),
      fetchAll<PlanProduct>((a, b) => supabase.from('products')
        .select('name, unit').eq('organization_id', organizationId).eq('is_active', true).order('name').order('id').range(a, b)),
    ]);
    return { rows, members, products, for: `${organizationId}|${year}` };
  }, [organizationId, year]);

  const refetch = useCallback(async () => {
    try { setData(await load()); setFailed(false); } catch (e) { console.error('[useProductionPlanning]', e); setFailed(true); }
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    load().then((d) => { if (!cancelled) setData(d); }).catch((e) => {
      console.error('[useProductionPlanning]', e);
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [load]);

  /** Grava só as células alteradas; as demais, e o que o cooperado mudou no app, ficam como estão. */
  const save = useCallback(async (cells: PlanCell[]) => {
    if (!organizationId) throw new Error('Cooperativa não selecionada.');
    for (let i = 0; i < cells.length; i += 500) {
      const { error } = await supabase.from('member_production_plan').upsert(
        cells.slice(i, i + 500).map(({ quantity, ...c }) => ({ ...c, year, organization_id: organizationId, estimated_quantity: quantity })),
        { onConflict: 'member_id,product_type,year,month' },
      );
      if (error) throw new Error(error.code === '42501' ? 'Só administradores da cooperativa podem alterar a previsão.' : error.message);
    }
  }, [organizationId, year]);

  return { data: data?.for === wanted ? data : null, failed, refetch, save, organizationId };
}
