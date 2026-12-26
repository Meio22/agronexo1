import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';

export interface DeliveryRow {
  id: string;
  date: string;
  contractId: string;
  contractName: string;
  contractType: string;
  memberKey: string;
  memberName: string;
  cpf: string;
  registration: string | number;
  community: string;
  product: string;
  unit: string;
  quantity: number;
  valuePerUnit: number;
  value: number;
  origin: 'producao' | 'rota';
}

const normalize = (s: string) =>
  (s || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export function useContractMembersReport() {
  const organizationId = useOrganizationId();

  return useQuery({
    queryKey: ['contract-members-report', organizationId],
    enabled: !!organizationId,
    queryFn: async (): Promise<DeliveryRow[]> => {
      const { data: membersData, error: membersError } = await supabase
        .from('members')
        .select('id, name, cpf, registration_number, communities(name)')
        .eq('organization_id', organizationId as string);

      if (membersError) throw membersError;

      const membersByName = new Map<string, any>();
      (membersData || []).forEach((m: any) => {
        const key = normalize(m.name || '');
        if (key && !membersByName.has(key)) membersByName.set(key, m);
      });

      const { data, error } = await supabase
        .from('contract_products')
        .select(`
          id,
          contract_id,
          product_type,
          unit,
          value_per_unit,
          contracts(id, name, type, is_active, delivered_at),
          production_contract_links(
            id,
            linked_quantity,
            created_at,
            delivered_at,
            source_member_name,
            member_production(
              id,
              product_type,
              unit,
              production_date,
              member_id,
              members(name, cpf, registration_number, communities(name))
            )
          )
        `)
        .eq('organization_id', organizationId as string);

      if (error) throw error;

      const rows: DeliveryRow[] = [];
      (data || []).forEach((p: any) => {
        const contract = p.contracts;
        const vpu = Number(p.value_per_unit || 0);
        (p.production_contract_links || []).forEach((link: any) => {
          const prod = link.member_production;
          const matched =
            prod?.members || (link.source_member_name ? membersByName.get(normalize(link.source_member_name)) : null);
          const memberId = prod?.member_id || matched?.id || null;
          const name = matched?.name || link.source_member_name || 'Não identificado';
          const qty = Number(link.linked_quantity || 0);
          rows.push({
            id: link.id,
            date: link.delivered_at || prod?.production_date || (link.created_at || '').slice(0, 10),
            contractId: p.contract_id,
            contractName: contract?.name || 'Contrato',
            contractType: contract?.type || '-',
            memberKey: memberId || `name:${normalize(name)}`,
            memberName: name,
            cpf: matched?.cpf || '',
            registration: matched?.registration_number ?? '',
            community: matched?.communities?.name || '',
            origin: prod ? 'producao' : 'rota',
            product: p.product_type,
            unit: prod?.unit || p.unit,
            quantity: qty,
            valuePerUnit: vpu,
            value: qty * vpu,
          });
        });
      });

      return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
    },
  });
}
