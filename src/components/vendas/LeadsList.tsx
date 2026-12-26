import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Edit, Trash2, MoreHorizontal, Search, Phone, CheckCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import LeadEditDialog from './LeadEditDialog';
import SendLeadMessageButton from './SendLeadMessageButton';

interface Lead {
  id: string;
  nome: string;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cnpj: string | null;
  empresa_contato: string | null;
  cidade: string | null;
  estado: string | null;
  status: string;
  prioridade: string;
  origem: string | null;
  observacoes: string | null;
  notas: string | null;
  convertido: boolean;
  created_at: string;
}

const statusColors: Record<string, string> = {
  novo: 'bg-blue-100 text-blue-800',
  contato: 'bg-yellow-100 text-yellow-800',
  proposta: 'bg-purple-100 text-purple-800',
  negociacao: 'bg-orange-100 text-orange-800',
  convertido: 'bg-green-100 text-green-800',
  perdido: 'bg-red-100 text-red-800',
};

const statusLabels: Record<string, string> = {
  novo: 'Novo',
  contato: 'Contato',
  proposta: 'Proposta',
  negociacao: 'Negociação',
  convertido: 'Convertido',
  perdido: 'Perdido',
};

const prioridadeColors: Record<string, string> = {
  baixa: 'bg-gray-100 text-gray-700',
  media: 'bg-yellow-100 text-yellow-700',
  alta: 'bg-red-100 text-red-700',
};

const LeadsList = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const fetchLeads = async () => {
    if (!organizationId) return;
    setLoading(true);
    let query = supabase
      .from('crm_leads')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (statusFilter !== 'todos') {
      query = query.eq('status', statusFilter as any);
    }

    const { data, error } = await query;
    if (!error && data) setLeads(data as Lead[]);
    setLoading(false);
  };

  useEffect(() => { fetchLeads(); }, [organizationId, statusFilter]);

  const filteredLeads = leads.filter(l => {
    if (!search) return true;
    const s = search.toLowerCase();
    return l.nome.toLowerCase().includes(s) ||
      l.empresa_contato?.toLowerCase().includes(s) ||
      l.telefone?.includes(s) ||
      l.cidade?.toLowerCase().includes(s);
  });

  const updateStatus = async (id: string, newStatus: string) => {
    const updateData: any = { status: newStatus };
    if (newStatus === 'convertido') {
      updateData.convertido = true;
      updateData.convertido_em = new Date().toISOString();
    }
    await supabase.from('crm_leads').update(updateData).eq('id', id);
    toast({ title: 'Status atualizado' });
    fetchLeads();
  };

  const deleteLead = async (id: string) => {
    if (!confirm('Excluir este lead?')) return;
    await supabase.from('crm_leads').delete().eq('id', id);
    toast({ title: 'Lead excluído' });
    fetchLeads();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <CardTitle className="text-lg">Leads ({filteredLeads.length})</CardTitle>
          <div className="flex gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, empresa, telefone..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="novo">Novo</SelectItem>
                <SelectItem value="contato">Contato</SelectItem>
                <SelectItem value="proposta">Proposta</SelectItem>
                <SelectItem value="negociacao">Negociação</SelectItem>
                <SelectItem value="convertido">Convertido</SelectItem>
                <SelectItem value="perdido">Perdido</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-center text-muted-foreground py-8">Carregando...</p>
        ) : filteredLeads.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            Nenhum lead encontrado. Use a aba "Prospectar" para buscar novos leads.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome / Empresa</TableHead>
                  <TableHead>Telefone</TableHead>
                  <TableHead>Cidade/UF</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeads.map(lead => (
                  <TableRow key={lead.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium text-sm">{lead.nome}</p>
                        {lead.empresa_contato && (
                          <p className="text-xs text-muted-foreground">{lead.empresa_contato}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{lead.whatsapp || lead.telefone || '-'}</TableCell>
                    <TableCell className="text-sm">
                      {lead.cidade ? `${lead.cidade}/${lead.estado}` : '-'}
                    </TableCell>
                    <TableCell>
                      <Badge className={statusColors[lead.status] || ''} variant="secondary">
                        {statusLabels[lead.status] || lead.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={prioridadeColors[lead.prioridade] || ''} variant="secondary">
                        {lead.prioridade}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{lead.origem || '-'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {(lead.whatsapp || lead.telefone) && (
                          <SendLeadMessageButton lead={lead} />
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setEditingLead(lead); setShowEditDialog(true); }}>
                              <Edit className="h-4 w-4 mr-2" /> Editar
                            </DropdownMenuItem>
                            {Object.keys(statusLabels).filter(s => s !== lead.status).map(s => (
                              <DropdownMenuItem key={s} onClick={() => updateStatus(lead.id, s)}>
                                {s === 'convertido' ? <CheckCircle className="h-4 w-4 mr-2" /> : <Phone className="h-4 w-4 mr-2" />}
                                Mover para {statusLabels[s]}
                              </DropdownMenuItem>
                            ))}
                            <DropdownMenuItem onClick={() => deleteLead(lead.id)} className="text-destructive">
                              <Trash2 className="h-4 w-4 mr-2" /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {showEditDialog && editingLead && (
          <LeadEditDialog
            lead={editingLead}
            open={showEditDialog}
            onOpenChange={setShowEditDialog}
            onSaved={fetchLeads}
          />
        )}
      </CardContent>
    </Card>
  );
};

export default LeadsList;
