import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ImportDialog, type SaveResult } from './ImportDialog';
import { MEMBER_COLUMNS, reviewMembers, type MemberImport } from '@/lib/memberImport';
import { downloadSheet, readSheet, type ReviewRow } from '@/lib/spreadsheet';
import { fetchAll } from '@/lib/fetchAll';
import type { LandRow } from '@/lib/memberList';
import type { Member } from '@/types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  members: Member[];
  land: Map<string, LandRow>;
  onSaved: () => void;
}

const explain = (e: { code?: string; message: string }) => {
  if (e.code === '23505' && e.message.includes('cpf')) return 'este CPF já está cadastrado no sistema.';
  if (e.code === '23505' && e.message.includes('email')) return 'este e-mail já está cadastrado no sistema.';
  if (e.code === 'PGRST204' && e.message.includes('caf_valid_until')) return 'o banco ainda não tem o campo Validade da CAF. Retire a coluna ou atualize o banco.';
  if (e.code === '42501' || e.code === 'PGRST116') return 'seu usuário não tem permissão para gravar este membro.';
  return e.message;
};

export function ImportMembersDialog({ open, onOpenChange, organizationId, members, land, onSaved }: Props) {
  const [communities, setCommunities] = useState<{ id: string; name: string }[] | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchAll<{ id: string; name: string }>((a, b) => supabase.from('communities').select('id, name')
      .or(`organization_id.eq.${organizationId},organization_id.is.null`).order('id').range(a, b))
      .then((d) => { if (!cancelled) setCommunities(d); })
      .catch((e) => { console.error('[ImportMembersDialog]', e); if (!cancelled) setCommunities(null); });
    return () => { cancelled = true; };
  }, [open, organizationId]);

  const save = async (rows: ReviewRow<MemberImport>[], onProgress: (n: number) => void): Promise<SaveResult> => {
    const result: SaveResult = { saved: 0, failures: [] };
    for (const [i, r] of rows.entries()) {
      const { id, member, land: landData, landId } = r.data!;
      let memberId = id;
      let stage = '';
      try {
        if (!id) {
          const { data, error } = await supabase.from('members')
            .insert({ ...member, organization_id: organizationId, status: 'active', member_type: 'cooperado', is_member: true } as never)
            .select('id').single();
          if (error) throw error;
          memberId = (data as { id: string }).id;
        } else if (Object.keys(member).length) {
          const { error } = await supabase.from('members').update(member as never).eq('id', id).select('id').single();
          if (error) throw error;
        }
        if (Object.keys(landData).length) {
          stage = 'os dados pessoais foram gravados, mas os da propriedade não: ';
          const { error } = landId
            ? await supabase.from('land_information').update(landData as never).eq('id', landId).select('id').single()
            : await supabase.from('land_information').insert({ ...landData, area_unit: 'hectares', member_id: memberId!, organization_id: organizationId } as never).select('id').single();
          if (error) throw error;
        }
        result.saved++;
      } catch (e) {
        result.failures.push({ line: r.line, title: r.title, message: stage + explain(e as { code?: string; message: string }) });
      }
      onProgress(i + 1);
    }
    onSaved();
    return result;
  };

  return (
    <ImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Importar membros"
      description="O sistema reconhece quem já está cadastrado pelo CPF ou pela matrícula. Células vazias não apagam nada. Você confere tudo antes de gravar."
      onTemplate={() => downloadSheet('modelo-membros.xlsx', [MEMBER_COLUMNS.map((c) => (c.key === 'cultivated_area' ? 'Área cultivada (ha)' : c.label))])}
      read={(bytes, name) => {
        if (!communities) throw new Error('A lista de comunidades ainda não carregou. Tente de novo em alguns segundos.');
        const sheet = readSheet(bytes, name, MEMBER_COLUMNS);
        return { sheet, rows: reviewMembers(sheet, members, land, communities) };
      }}
      save={save}
    />
  );
}
