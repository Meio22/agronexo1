import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Plus, FileSignature, FileText } from 'lucide-react';
import { FNDE_MODALIDADES, formatCurrency } from '@/utils/fndeConstants';
import jsPDF from 'jspdf';

interface Prefeitura {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  cnpj: string;
}

interface Termo {
  id: string;
  prefeitura_id: string;
  ano_referencia: number;
  meta_percentual: number;
  valor_total_pnae: number;
  meta_agricultura_familiar: number;
  status: string;
  aceite_digital_em: string | null;
  aceite_por: string | null;
  observacoes: string | null;
  created_at: string;
  pnae_prefeituras?: { nome: string; cidade: string | null; estado: string | null };
}

const statusColors: Record<string, string> = {
  rascunho: 'secondary',
  enviado: 'default',
  aceito: 'default',
  recusado: 'destructive',
};

const statusLabels: Record<string, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  aceito: 'Aceito',
  recusado: 'Recusado',
};

const PnaeTermosCompromisso = () => {
  const [termos, setTermos] = useState<Termo[]>([]);
  const [prefeituras, setPrefeituras] = useState<Prefeitura[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedPrefeitura, setSelectedPrefeitura] = useState('');
  const [anoRef, setAnoRef] = useState(new Date().getFullYear().toString());
  const [observacoes, setObservacoes] = useState('');

  const fetchTermos = async () => {
    setLoading(true);
    const { data } = await invokePnae('pnae-termos-compromisso', {
      body: { action: 'list' },
    });
    if (data?.termos) setTermos(data.termos);
    setLoading(false);
  };

  const fetchPrefeituras = async () => {
    const { data } = await invokePnae('pnae-prefeituras', { body: {} });
    if (data?.prefeituras) setPrefeituras(data.prefeituras);
  };

  useEffect(() => {
    fetchTermos();
    fetchPrefeituras();
  }, []);

  const handleCreate = async () => {
    if (!selectedPrefeitura || !anoRef) {
      toast({ title: 'Erro', description: 'Selecione a prefeitura e o ano', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const { data, error } = await invokePnae('pnae-termos-compromisso', {
      body: { action: 'create', prefeitura_id: selectedPrefeitura, ano_referencia: parseInt(anoRef), observacoes },
    });
    if (error || data?.error) {
      toast({ title: 'Erro', description: data?.error || 'Erro ao criar termo', variant: 'destructive' });
    } else {
      toast({ title: 'Sucesso', description: 'Termo de compromisso criado!' });
      setModalOpen(false);
      setSelectedPrefeitura('');
      setObservacoes('');
      fetchTermos();
    }
    setSaving(false);
  };

  const handleStatusUpdate = async (id: string, status: string) => {
    const { error } = await invokePnae('pnae-termos-compromisso', {
      body: { action: 'update_status', id, status },
    });
    if (!error) {
      toast({ title: 'Status atualizado' });
      fetchTermos();
    }
  };

  const generatePDF = (termo: Termo) => {
    const doc = new jsPDF();
    const prefNome = termo.pnae_prefeituras?.nome || 'Prefeitura';
    const prefLocal = [termo.pnae_prefeituras?.cidade, termo.pnae_prefeituras?.estado].filter(Boolean).join('/');

    doc.setFontSize(16);
    doc.text('Termo de Compromisso — PNAE', 105, 20, { align: 'center' });
    doc.setFontSize(10);
    doc.text('Resolução FNDE nº 4/2026 — Meta 45% Agricultura Familiar', 105, 28, { align: 'center' });

    doc.setFontSize(12);
    doc.text(`Prefeitura: ${prefNome}`, 20, 45);
    doc.text(`Localidade: ${prefLocal}`, 20, 53);
    doc.text(`Ano de Referência: ${termo.ano_referencia}`, 20, 61);

    doc.setFontSize(11);
    doc.text('Valores Calculados:', 20, 78);

    doc.setFontSize(10);
    doc.text(`Valor Total PNAE: ${formatCurrency(termo.valor_total_pnae)}`, 25, 88);
    doc.text(`Meta Agricultura Familiar (${termo.meta_percentual}%): ${formatCurrency(termo.meta_agricultura_familiar)}`, 25, 96);

    // FNDE Table
    let y = 115;
    doc.setFontSize(10);
    doc.text('Tabela de Referência FNDE — Valores Per Capita:', 20, y);
    y += 10;

    doc.setFontSize(8);
    doc.text('Modalidade', 20, y);
    doc.text('Per Capita/Dia', 90, y);
    doc.text('Fundo Anual', 130, y);
    doc.text('Meta AF (45%)', 165, y);
    y += 6;

    FNDE_MODALIDADES.forEach(m => {
      doc.text(m.label, 20, y);
      doc.text(formatCurrency(m.perCapitaDia), 90, y);
      doc.text(formatCurrency(m.fundoAnual), 130, y);
      doc.text(formatCurrency(m.metaAF), 165, y);
      y += 5;
    });

    if (termo.observacoes) {
      y += 10;
      doc.setFontSize(10);
      doc.text('Observações:', 20, y);
      y += 7;
      doc.setFontSize(9);
      const lines = doc.splitTextToSize(termo.observacoes, 170);
      doc.text(lines, 20, y);
    }

    y = 250;
    doc.setFontSize(9);
    doc.text('_______________________________', 30, y);
    doc.text('Entidade Gestora', 50, y + 6);
    doc.text('_______________________________', 120, y);
    doc.text('Prefeitura', 145, y + 6);

    doc.save(`Termo_Compromisso_${prefNome}_${termo.ano_referencia}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Termos de Compromisso</h1>
          <p className="text-muted-foreground">Gestão dos termos de compromisso PNAE com as prefeituras</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Termo
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prefeitura</TableHead>
                  <TableHead>Ano</TableHead>
                  <TableHead>Valor Total PNAE</TableHead>
                  <TableHead>Meta AF (45%)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {termos.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum termo cadastrado</TableCell></TableRow>
                ) : (
                  termos.map(t => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.pnae_prefeituras?.nome || '-'}</TableCell>
                      <TableCell>{t.ano_referencia}</TableCell>
                      <TableCell>{formatCurrency(t.valor_total_pnae)}</TableCell>
                      <TableCell>{formatCurrency(t.meta_agricultura_familiar)}</TableCell>
                      <TableCell>
                        <Badge variant={statusColors[t.status] as any || 'secondary'}>
                          {statusLabels[t.status] || t.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          {t.status === 'rascunho' && (
                            <Button size="sm" variant="outline" onClick={() => handleStatusUpdate(t.id, 'enviado')}>
                              Enviar
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => generatePDF(t)}>
                            <FileText className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Termo de Compromisso</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Prefeitura *</Label>
              <Select value={selectedPrefeitura} onValueChange={setSelectedPrefeitura}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {prefeituras.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Ano de Referência *</Label>
              <Select value={anoRef} onValueChange={setAnoRef}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[2025, 2026, 2027].map(y => (
                    <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea value={observacoes} onChange={e => setObservacoes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={saving}>{saving ? 'Criando...' : 'Criar Termo'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PnaeTermosCompromisso;
