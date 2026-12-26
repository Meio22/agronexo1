import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Check, X } from 'lucide-react';
import { formatDateBR } from '@/utils/dateUtils';

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome', email: 'E-mail', cpf: 'CPF', rg: 'RG', birth_date: 'Data de nascimento',
  mother_name: 'Nome da mãe', marital_status: 'Estado civil', phone: 'Telefone', whatsapp: 'WhatsApp',
  caf_dap_number: 'CAF/DAP', zip_code: 'CEP', street: 'Rua', number: 'Número', neighborhood: 'Bairro',
  city: 'Cidade', state: 'UF', address: 'Endereço', bank_name: 'Banco', bank_code: 'Código do banco',
  branch: 'Agência', account_number: 'Conta', account_type: 'Tipo de conta',
  account_holder_name: 'Titular', pix_key: 'Chave PIX', pix_key_type: 'Tipo da chave PIX',
};

interface RequestRow {
  id: string;
  member_id: string;
  organization_id: string;
  payload: any;
  created_at: string;
  members?: { name: string } | null;
}

export default function PendingProfileUpdates() {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Record<string, Record<string, boolean>>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['member-profile-updates', organizationId],
    enabled: !!organizationId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_profile_updates')
        .select('*, members(name)')
        .eq('organization_id', organizationId!)
        .eq('status', 'pendente')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as RequestRow[];
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ['members-for-profile-updates', organizationId],
    enabled: !!organizationId && requests.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .in('id', requests.map((r) => r.member_id));
      if (error) throw error;
      return data || [];
    },
  });

  const membersById = useMemo(
    () => Object.fromEntries(members.map((m: any) => [m.id, m])),
    [members],
  );

  const approve = useMutation({
    mutationFn: async ({ req, fields }: { req: RequestRow; fields: string[] }) => {
      const payload = req.payload || {};
      const memberPatch: TablesUpdate<'members'> = {};
      for (const f of fields) {
        if (payload.member && payload.member[f] !== undefined) {
          Object.assign(memberPatch, { [f]: payload.member[f] });
        }
      }
      if (Object.keys(memberPatch).length > 0) {
        const { error } = await supabase.from('members').update(memberPatch).eq('id', req.member_id);
        if (error) throw error;
      }

      if (payload.spouse && Object.values(payload.spouse).some((v) => v)) {
        const { data: existing } = await supabase
          .from('member_spouses').select('id').eq('member_id', req.member_id).maybeSingle();
        if (existing) {
          const { error } = await supabase.from('member_spouses').update(payload.spouse).eq('id', existing.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('member_spouses')
            .insert({ ...payload.spouse, member_id: req.member_id, organization_id: req.organization_id });
          if (error) throw error;
        }
      }

      if (Array.isArray(payload.dependents)) {
        await supabase.from('member_dependents').delete().eq('member_id', req.member_id);
        if (payload.dependents.length > 0) {
          const { error } = await supabase.from('member_dependents').insert(
            payload.dependents.map((d: any) => ({
              ...d, member_id: req.member_id, organization_id: req.organization_id,
            })),
          );
          if (error) throw error;
        }
      }

      if (payload.land && Object.values(payload.land).some((v) => v !== null && v !== '' && v !== 'ha')) {
        const { data: existing } = await supabase
          .from('land_information').select('id').eq('member_id', req.member_id).maybeSingle();
        if (existing) {
          const { error } = await supabase.from('land_information').update(payload.land).eq('id', existing.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('land_information')
            .insert({ ...payload.land, member_id: req.member_id, organization_id: req.organization_id });
          if (error) throw error;
        }
      }

      const { data: userRes } = await supabase.auth.getUser();
      const { error: updErr } = await supabase.from('member_profile_updates').update({
        status: 'aprovado',
        reviewed_at: new Date().toISOString(),
        reviewed_by: userRes?.user?.id || null,
        review_notes: notes[req.id] || null,
      }).eq('id', req.id);
      if (updErr) throw updErr;

      await supabase.from('member_notifications').insert({
        organization_id: req.organization_id,
        member_id: req.member_id,
        title: 'Cadastro aprovado',
        body: 'Suas atualizações cadastrais foram aprovadas pela cooperativa.',
        type: 'profile',
        link: '/app/cadastro',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['member-profile-updates'] });
      queryClient.invalidateQueries({ queryKey: ['members'] });
      toast({ title: 'Atualização aprovada' });
    },
    onError: (e: any) => toast({ title: 'Erro ao aprovar', description: e.message, variant: 'destructive' }),
  });

  const reject = useMutation({
    mutationFn: async (req: RequestRow) => {
      const { data: userRes } = await supabase.auth.getUser();
      const { error } = await supabase.from('member_profile_updates').update({
        status: 'recusado',
        reviewed_at: new Date().toISOString(),
        reviewed_by: userRes?.user?.id || null,
        review_notes: notes[req.id] || null,
      }).eq('id', req.id);
      if (error) throw error;
      await supabase.from('member_notifications').insert({
        organization_id: req.organization_id,
        member_id: req.member_id,
        title: 'Cadastro não aprovado',
        body: notes[req.id]
          ? `Sua atualização cadastral foi recusada: ${notes[req.id]}`
          : 'Sua atualização cadastral foi recusada pela cooperativa.',
        type: 'profile',
        link: '/app/cadastro',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['member-profile-updates'] });
      toast({ title: 'Solicitação recusada' });
    },
    onError: (e: any) => toast({ title: 'Erro ao recusar', description: e.message, variant: 'destructive' }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando solicitações...</p>;
  if (requests.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">Nenhuma atualização pendente.</p>;
  }

  return (
    <div className="space-y-4">
      {requests.map((req) => {
        const current = membersById[req.member_id] || {};
        const proposed = req.payload?.member || {};
        const changed = Object.keys(proposed).filter(
          (k) => String(proposed[k] ?? '') !== String(current[k] ?? ''),
        );
        const sel = selected[req.id] || {};
        const selectedFields = changed.filter((f) => sel[f] !== false);

        return (
          <Card key={req.id}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                {req.members?.name || current.name || 'Cooperado'}
                <Badge variant="secondary">Enviado em {formatDateBR(req.created_at)}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {changed.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma alteração nos dados principais.</p>
              ) : (
                <div className="space-y-2">
                  {changed.map((f) => (
                    <div key={f} className="flex items-start gap-3 text-sm border rounded-lg p-2">
                      <Checkbox
                        checked={sel[f] !== false}
                        onCheckedChange={(v) =>
                          setSelected({ ...selected, [req.id]: { ...sel, [f]: !!v } })
                        }
                      />
                      <div className="min-w-0">
                        <div className="font-medium">{FIELD_LABELS[f] || f}</div>
                        <div className="text-xs text-muted-foreground break-words">
                          <span className="line-through">{String(current[f] ?? '—')}</span>
                          {' → '}
                          <span className="text-foreground font-medium">{String(proposed[f] ?? '—')}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(req.payload?.spouse || req.payload?.dependents || req.payload?.land) && (
                <p className="text-xs text-muted-foreground">
                  A solicitação também inclui dados de cônjuge, dependentes e/ou propriedade, que serão gravados ao aprovar.
                </p>
              )}

              <Textarea
                rows={2}
                placeholder="Observação (opcional)"
                value={notes[req.id] || ''}
                onChange={(e) => setNotes({ ...notes, [req.id]: e.target.value })}
              />

              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => approve.mutate({ req, fields: changed })}>
                  <Check className="h-4 w-4 mr-1" /> Aprovar tudo
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedFields.length === 0}
                  onClick={() => approve.mutate({ req, fields: selectedFields })}
                >
                  Aprovar selecionados ({selectedFields.length})
                </Button>
                <Button size="sm" variant="destructive" onClick={() => reject.mutate(req)}>
                  <X className="h-4 w-4 mr-1" /> Recusar
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
