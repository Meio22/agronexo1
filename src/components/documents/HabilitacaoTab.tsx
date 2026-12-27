import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/hooks/use-toast';
import { documentos, useChamadasEmPreparo, useGravarDocumento } from '@/hooks/useDocumentos';
import { resumoHabilitacao, situacaoItem, type Documento, type ItemHabilitacao } from '@/lib/documentos';
import { dataBR, situacao } from '@/lib/vendas';
import type { PedidoDocumento } from './DocumentoDialog';

interface Props { org: string; docs: Documento[]; itens: ItemHabilitacao[]; hoje: string; podeEditar: boolean; pedir: (p: PedidoDocumento) => void }

export function HabilitacaoTab({ org, docs, itens, hoje, podeEditar, pedir }: Props) {
  const { toast } = useToast();
  const gravar = useGravarDocumento();
  const { data: vendas = [] } = useChamadasEmPreparo(org);
  const [novo, setNovo] = useState<{ nome: string; obs: string } | null>(null);
  const r = resumoHabilitacao(itens, docs, hoje), faltam = r.total - r.prontos;
  const executar = async (acao: () => Promise<unknown>) => {
    try { await gravar.mutateAsync(acao); return true; } catch (e) { toast({ title: 'Não foi possível salvar', description: (e as Error).message, variant: 'destructive' }); return false; }
  };
  return (
    <div className="space-y-4">
      <p className={`rounded-lg border p-4 text-sm ${faltam ? 'bg-warning-soft' : 'bg-success-soft'}`}>
        {faltam ? <><b>{faltam === 1 ? 'Falta 1 item' : `Faltam ${faltam} itens`} para a cooperativa se habilitar.</b> Resolva antes de enviar a próxima proposta.</> : <><b>Habilitação completa.</b> A cooperativa pode enviar propostas para chamadas do PNAE e do PAA.</>}
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Documentos de habilitação</CardTitle><CardDescription>Lista de referência para cooperativas e associações (grupo formal). Confirme sempre no edital de cada chamada.</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {itens.map((i) => {
                const s = situacaoItem(i, docs, hoje);
                return (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <div className="min-w-[14rem] flex-1">
                      <p className={`font-medium ${i.not_applicable ? 'text-muted-foreground' : ''}`}>{i.name}</p>
                      {i.notes && <p className="text-sm text-muted-foreground">{i.notes}</p>}
                      {!i.item_key && !i.not_applicable && podeEditar && docs.length > 0 && (
                        <select aria-label={`Documento de ${i.name}`} className="mt-1 max-w-full rounded-md border bg-background px-2 py-1 text-sm" value={i.document_id ?? ''} onChange={(e) => { const v = e.target.value || null; void executar(() => documentos.mudarItem(i.id, { document_id: v })); }}>
                          <option value="">Escolher um documento da lista</option>
                          {docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={s.tone}>{s.texto}</StatusPill>
                      {podeEditar && s.renovar && <Button size="sm" variant={s.pronto ? 'outline' : 'default'} onClick={() => pedir({ modo: s.renovar!.file_path ? 'renovar' : 'corrigir', doc: s.renovar })}>{s.renovar.file_path ? 'Renovar' : 'Anexar'}<span className="sr-only">: {i.name}</span></Button>}
                      {podeEditar && s.falta && <Button size="sm" onClick={() => pedir({ modo: 'novo', tipo: s.falta, nome: s.falta === 'outro' ? i.name : undefined, aoSalvar: i.item_key ? undefined : (id) => documentos.mudarItem(i.id, { document_id: id }) })}>Enviar<span className="sr-only">: {i.name}</span></Button>}
                      {podeEditar && !i.per_call && <Button size="sm" variant="ghost" disabled={gravar.isPending} onClick={() => void executar(() => documentos.mudarItem(i.id, { not_applicable: !i.not_applicable }))}>{i.not_applicable ? 'Voltar a exigir' : 'Não se aplica'}<span className="sr-only">: {i.name}</span></Button>}
                      {podeEditar && !i.item_key && <Button size="sm" variant="ghost" aria-label={`Remover ${i.name} da lista`} disabled={gravar.isPending} onClick={() => confirm(`Remover "${i.name}" da lista de habilitação? O documento continua guardado.`) && void executar(() => documentos.excluirItem(i.id))}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {podeEditar && (novo ? (
              <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (novo.nome.trim() && await executar(() => documentos.criarItem(org, novo.nome, novo.obs))) setNovo(null); }}>
                <Input autoFocus aria-label="Nome do item" className="min-w-[12rem] flex-1" placeholder="Ex.: Certidão Negativa Estadual" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
                <Input aria-label="Observação do item" className="min-w-[12rem] flex-1" placeholder="Observação (opcional)" value={novo.obs} onChange={(e) => setNovo({ ...novo, obs: e.target.value })} />
                <Button type="submit" disabled={gravar.isPending || !novo.nome.trim()}>Adicionar</Button><Button type="button" variant="outline" onClick={() => setNovo(null)}>Cancelar</Button>
              </form>
            ) : <Button className="mt-3" variant="outline" size="sm" onClick={() => setNovo({ nome: '', obs: '' })}><Plus className="mr-1 h-4 w-4" /> Item exigido por um edital</Button>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Chamadas em preparação</CardTitle><CardDescription>Demandas e pedidos do PNAE e do PAA</CardDescription></CardHeader>
          <CardContent>
            {vendas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma no momento.</p> : (
              <ul className="divide-y">{vendas.map((v) => { const s = situacao({ ...v, forma: '', is_active: true, delivered_at: null, encerrada_em: null }); return (
                <li key={v.id} className="flex items-center justify-between gap-2 py-3"><div className="min-w-0"><Link className="font-medium underline-offset-2 hover:underline" to={`/contracts/${v.id}`}>{v.name}</Link><p className="text-sm text-muted-foreground">{v.canal ?? v.type}{v.prazo_resposta ? `, responder até ${dataBR(v.prazo_resposta)}` : ''}</p></div><StatusPill tone={s.tone}>{s.texto}</StatusPill></li>
              ); })}</ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
