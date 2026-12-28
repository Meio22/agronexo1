import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { brl, type Lead } from '@/lib/prospeccao';
import SendLeadMessageButton from '../SendLeadMessageButton';

export default function LeadDialog({ lead, produtos, onClose, organizationId, onChange }: { lead: Lead | null; produtos: any[]; onClose: () => void; organizationId: string | null; onChange: () => void }) {
  const [hist, setHist] = useState<any[]>([]);
  const [nota, setNota] = useState('');
  const [proposta, setProposta] = useState('');
  useEffect(() => {
    if (!lead) return;
    setProposta('');
    supabase.from('lead_interacoes').select('*').eq('lead_id', lead.id).order('created_at', { ascending: false }).then(({ data }) => setHist(data || []));
  }, [lead]);
  if (!lead) return null;

  const gerarProposta = () => {
    const itens = produtos.filter((p) => (lead.produtos_sugeridos || []).includes(p.name));
    const linhas = itens.map((p) => `• ${p.name}: ${Number(p.price_per_unit).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} / ${p.unit}`);
    setProposta(`Olá, ${lead.nome}! Segue nossa proposta de produtos frescos da agricultura familiar:\n\n${linhas.join('\n') || '• (selecione produtos no catálogo)'}\n\nEntregamos em ${lead.cidade || 'sua cidade'}. Podemos montar um pedido semanal para vocês?`);
  };
  const addNota = async () => {
    if (!nota.trim()) return;
    await supabase.from('lead_interacoes').insert({ organization_id: organizationId, lead_id: lead.id, tipo: 'nota', descricao: nota.trim() });
    setNota('');
    const { data } = await supabase.from('lead_interacoes').select('*').eq('lead_id', lead.id).order('created_at', { ascending: false });
    setHist(data || []);
  };

  return (
    <Dialog open={!!lead} onOpenChange={(o) => { if (!o) { onClose(); onChange(); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{lead.nome}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            {lead.score != null && <Badge>Nota {lead.score}</Badge>}
            {lead.porte && <Badge variant="secondary">Porte {lead.porte}</Badge>}
            {lead.potencial_mensal > 0 && <Badge variant="outline">{brl(Number(lead.potencial_mensal))}/mês</Badge>}
            {lead.avaliacao && <Badge variant="outline">★ {lead.avaliacao}</Badge>}
          </div>
          <p className="text-muted-foreground">{[lead.categoria, lead.endereco?.texto || lead.endereco?.address, lead.telefone].filter(Boolean).join(' · ')}</p>
          {lead.website && <a href={lead.website} target="_blank" rel="noreferrer" className="text-primary underline break-all">{lead.website}</a>}
          {lead.motivo_ia && <p><b>Por que essa nota:</b> {lead.motivo_ia}</p>}
          {lead.produtos_sugeridos?.length > 0 && <div className="flex flex-wrap gap-1">{lead.produtos_sugeridos.map((p: string) => <Badge key={p} variant="secondary">{p}</Badge>)}</div>}
          {lead.mensagem_ia && <div className="rounded-md bg-muted p-3 whitespace-pre-wrap">{lead.mensagem_ia}</div>}
          <div className="flex flex-wrap gap-2">
            <SendLeadMessageButton lead={lead} defaultMessage={lead.mensagem_ia} label="Enviar abordagem" />
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={gerarProposta}><FileText className="h-3 w-3" />Gerar proposta</Button>
          </div>
          {proposta && (
            <div className="space-y-2">
              <Textarea rows={8} value={proposta} onChange={(e) => setProposta(e.target.value)} />
              <SendLeadMessageButton lead={lead} defaultMessage={proposta} label="Enviar proposta" />
            </div>
          )}
          <div className="border-t pt-3 space-y-2">
            <Label>Histórico de contatos</Label>
            <div className="flex gap-2"><Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: ligou, pediu visita na terça" /><Button size="sm" onClick={addNota}>Registrar</Button></div>
            {hist.map((h) => <p key={h.id} className="text-xs"><span className="text-muted-foreground">{new Date(h.created_at).toLocaleString('pt-BR')} · {h.tipo}:</span> {h.descricao}</p>)}
            {!hist.length && <p className="text-xs text-muted-foreground">Nenhum contato registrado.</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
