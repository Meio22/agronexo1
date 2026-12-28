import { useState } from 'react';
import { FileText, MoreHorizontal, Pencil, Plus, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Assinatura, Coop, Plano, StatusIntegracao, cobranca, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { CICLOS, dataBR, proximaDoCiclo, reais, textoRegras } from '@/lib/cobranca';
import { AssinaturaDialog } from './AssinaturaDialog';
import { BoletoDialog } from './BoletoDialog';
import { Confirmacao, ConfirmarDialog } from './ConfirmarDialog';

const BADGE = { ATIVA: ['ok', 'Ativa'], PENDENTE: ['warn', 'Pendente'], INADIMPLENTE: ['bad', 'Inadimplente'], CANCELADA: ['neutral', 'Cancelada'] } as const;

export function AssinaturasTab({ coops, planos, assinaturas, status }: { coops: Coop[]; planos: Plano[]; assinaturas: Assinatura[]; status?: StatusIntegracao }) {
  const atualizar = useAtualizarCobrancas();
  const [form, setForm] = useState<{ open: boolean; editing: Assinatura | null }>({ open: false, editing: null });
  const [avulso, setAvulso] = useState<Assinatura | null>(null);
  const [pedido, setPedido] = useState<Confirmacao | null>(null);
  const nome = (id: string) => coops.find((c) => c.id === id)?.name || '-';
  // As em vigor primeiro; dentro de cada grupo, a ordem do banco (mais recentes)
  const lista = [...assinaturas].sort((a, b) => Number(a.status === 'CANCELADA') - Number(b.status === 'CANCELADA'));

  const cancelar = (a: Assinatura) => setPedido({
    titulo: 'Cancelar assinatura?', botao: 'Cancelar assinatura',
    texto: `${nome(a.cooperativa_id)} deixa de ter este plano${a.asaas_subscription_id ? ', e o Asaas para de gerar novos boletos e cancela os que estão em aberto' : ''}. Esta ação não pode ser desfeita.`,
    executar: async () => {
      const r = await cobranca({ acao: 'cancelar_assinatura', assinatura_id: a.id });
      toast.success('Assinatura cancelada.');
      if (r.abertos) toast.warning(`${r.abertos} boleto(s) continuam em aberto. Cancele na aba Boletos e Cobranças, se for o caso.`, { duration: 12000 });
      atualizar();
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setForm({ open: true, editing: null })}><Plus className="mr-2 h-4 w-4" />Vincular Plano à Cooperativa</Button></div>
      <Card><CardContent className="pt-6">
        <Table>
          <TableHeader><TableRow><TableHead>Cooperativa</TableHead><TableHead>Plano</TableHead><TableHead>Valor</TableHead><TableHead>Próx. vencimento</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>
            {lista.map((a) => (
              <TableRow key={a.id}>
                <TableCell><div className="font-medium">{nome(a.cooperativa_id)}</div><div className="break-all text-xs text-muted-foreground">{a.email_financeiro}</div></TableCell>
                <TableCell>{planos.find((p) => p.id === a.plano_id)?.nome || '-'}<div className="text-xs text-muted-foreground">{a.asaas_subscription_id ? 'Cobrança automática' : 'Sem cobrança automática'}{a.ambiente && status?.asaas && a.ambiente !== status.ambiente && ` · criada no ambiente de ${a.ambiente === 'sandbox' ? 'teste' : 'produção'}`}</div>{textoRegras({ desconto: a.desconto_padrao, juros: a.juros_padrao, multa: a.multa_padrao }).map((t) => <div key={t} className="text-xs text-muted-foreground">{t}</div>)}</TableCell>
                <TableCell className="tabular-nums">{reais(a.valor_acordado)}<div className="text-xs text-muted-foreground">{CICLOS[a.ciclo].nome}</div></TableCell>
                <TableCell>{!a.proxima_cobranca ? '-' : dataBR(a.asaas_subscription_id ? a.proxima_cobranca : proximaDoCiclo(a.proxima_cobranca, a.ciclo))}</TableCell>
                <TableCell><Badge variant={BADGE[a.status][0]}>{BADGE[a.status][1]}</Badge></TableCell>
                <TableCell className="text-right">
                  {a.status !== 'CANCELADA' && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Ações de ${nome(a.cooperativa_id)}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setForm({ open: true, editing: a })}><Pencil className="mr-2 h-4 w-4" />Alterar plano</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setAvulso(a)}><FileText className="mr-2 h-4 w-4" />Emitir boleto</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => cancelar(a)}><XCircle className="mr-2 h-4 w-4" />Cancelar assinatura</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {lista.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Nenhuma cooperativa com plano vinculado</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent></Card>
      {form.open && <AssinaturaDialog editing={form.editing} onClose={() => setForm({ ...form, open: false })} coops={coops} planos={planos} assinaturas={assinaturas} status={status} />}
      {avulso && <BoletoDialog assinatura={avulso} onClose={() => setAvulso(null)} coops={coops} planos={planos} assinaturas={assinaturas} />}
      <ConfirmarDialog pedido={pedido} onClose={() => setPedido(null)} />
    </div>
  );
}
