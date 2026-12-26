import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export interface PlanRow {
  id: string;
  member_id: string;
  product_type: string;
  year: number;
  month: number;
  estimated_quantity: number;
  unit: string | null;
  notes: string | null;
  member: { id: string; name: string; registration_number: string | null } | null;
}

export interface ProductAggregate {
  product_type: string;
  unit: string;
  months: number[]; // 12 entries, sum per month
  total: number;
  members: Array<{
    member_id: string;
    member_name: string;
    months: number[];
    total: number;
  }>;
}

export interface MemberAggregate {
  member_id: string;
  member_name: string;
  registration_number: string | null;
  products: Array<{
    product_type: string;
    unit: string;
    months: number[];
    total: number;
  }>;
  total: number;
}

export function useProductionPlanning(year: number) {
  const organizationId = useOrganizationId();
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!organizationId) return;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from('member_production_plan')
        .select('*, member:members(id,name,registration_number)')
        .eq('organization_id', organizationId)
        .eq('year', year);
      if (cancelled) return;
      if (error) {
        console.error('[useProductionPlanning]', error);
        setRows([]);
      } else {
        setRows((data || []) as any);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, year]);

  const byProduct = useMemo<ProductAggregate[]>(() => {
    const map = new Map<string, ProductAggregate>();
    for (const r of rows) {
      if (!map.has(r.product_type)) {
        map.set(r.product_type, {
          product_type: r.product_type,
          unit: r.unit || 'kg',
          months: Array(12).fill(0),
          total: 0,
          members: [],
        });
      }
      const agg = map.get(r.product_type)!;
      const qty = Number(r.estimated_quantity || 0);
      agg.months[r.month - 1] += qty;
      agg.total += qty;
      let m = agg.members.find((x) => x.member_id === r.member_id);
      if (!m) {
        m = {
          member_id: r.member_id,
          member_name: r.member?.name || '—',
          months: Array(12).fill(0),
          total: 0,
        };
        agg.members.push(m);
      }
      m.months[r.month - 1] += qty;
      m.total += qty;
    }
    return Array.from(map.values()).sort((a, b) => a.product_type.localeCompare(b.product_type));
  }, [rows]);

  const byMember = useMemo<MemberAggregate[]>(() => {
    const map = new Map<string, MemberAggregate>();
    for (const r of rows) {
      if (!map.has(r.member_id)) {
        map.set(r.member_id, {
          member_id: r.member_id,
          member_name: r.member?.name || '—',
          registration_number: r.member?.registration_number || null,
          products: [],
          total: 0,
        });
      }
      const agg = map.get(r.member_id)!;
      let p = agg.products.find((x) => x.product_type === r.product_type);
      if (!p) {
        p = {
          product_type: r.product_type,
          unit: r.unit || 'kg',
          months: Array(12).fill(0),
          total: 0,
        };
        agg.products.push(p);
      }
      const qty = Number(r.estimated_quantity || 0);
      p.months[r.month - 1] += qty;
      p.total += qty;
      agg.total += qty;
    }
    return Array.from(map.values()).sort((a, b) => a.member_name.localeCompare(b.member_name));
  }, [rows]);

  return { rows, byProduct, byMember, loading };
}
