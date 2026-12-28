import { useState } from 'react';
import { Copy, Download, ExternalLink, FileText, Link2, Loader2, Mail, RefreshCw, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { baixarPdf, Contrato, gerirContrato, linkPdf, SignatarioLinha, useAtualizarContratos, useEventosContrato } from '@/hooks/useContratos';
import { ACOES, emAberto, ENTREGAS, Parametros, statusNaTela, TIPOS_CONTRATO, VERIFICACOES } from '@/lib/contratoAssinatura';
import { BADGE_CONTRATO, BADGE_SIGNATARIO, dia, EVENTOS, quando } from './rotulos';
import { SeloSandbox } from './SeloSandbox';

const simNao = (v: boolean) => (v ? 'Sim' : 'Não');
const linhas = (p: Parametros, prazo: string | null): [string, string][] => [
  ['Mensagem', p.mensagem || 'Padrão da Autentique'], ['Assinar até', prazo ? dia(prazo) : 'Sem prazo'],
  ['Aviso antes do prazo', p.avisar_dias_antes ? `${p.avisar_dias_antes} dia(s)` : 'Não'], ['Lembrete', p.lembrete === 'DAILY' ? 'Todo dia' : p.lembrete === 'WEEKLY' ? 'Toda semana' : 'Não'],
  ['Assinar em ordem', simNao(p.em_ordem)], ['Pode recusar', simNao(p.pode_recusar || !!p.lembrete)], ['Para se alguém recusar', simNao(p.parar_se_recusar && (p.pode_recusar || !!p.lembrete))],
  ['Exige rolar até o fim', simNao(p.exigir_leitura)], ['Pede CPF', simNao(!p.dispensar_cpf)], ['Pede data de nascimento', simNao(!p.dispensar_nascimento)], ['Página de auditoria', simNao(p.pagina_auditoria)],
  ['Rodapé', p.rodape ? { BOTTOM: 'Embaixo', LEFT: 'À esquerda', RIGHT: 'À direita' }[p.rodape] : 'Padrão da conta'], ['Avisa ao assinar', simNao(p.avisar_assinatura)], ['Avisa ao concluir', simNao(p.avisar_conclusao)],
  ['Cópia ao concluir', p.copias.join(', ') || 'Ninguém'], ['Acompanhantes', p.acompanhantes.join(', ') || 'Ninguém'],
];

export function ContratoDetalhes({ contrato: c, cooperativa, sincronizando, onSincronizar, onCancelar, onClose }: { contrato: Contrato; cooperativa: string; sincronizando: boolean; onSincronizar: () => void; onCancelar: () => void; onClose: () => void }) {
  const atualizar = useAtualizarContratos();
  const eventos = useEventosContrato(c.id);
  const [ocupado, setOcupado] = useState('');
  const st = statusNaTela(c), aberto = emAberto(st);
  const fazer = async (chave: string, g: () => Promise<unknown>) => { setOcupado(chave); try { await g(); } catch (e: any) { toast.error(e.message, { duration: 10000 }); } finally { setOcupado(''); atualizar(); } };
  // A aba abre antes da resposta: depois dela o navegador bloquearia
  const abrir = (caminho: string) => { const j = window.open('', '_blank'); if (j) j.opener = null; return fazer(caminho, async () => { try { const u = await linkPdf(caminho); if (j) j.location.href = u; else window.location.href = u; } catch (e) { j?.close(); throw e; } }); };
  const baixar = (caminho: string, nome: string) => fazer(caminho, async () => { const u = URL.createObjectURL(await baixarPdf(caminho)), a = document.createElement('a'); a.href = u; a.download = nome.replace(/[\\/:*?"<>|]/g, '-'); a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); });
  const copiar = async (l: string) => { try { await navigator.clipboard.writeText(l); toast.success('Link copiado.'); } catch { toast.error('Não foi possível copiar. Abra o link e copie o endereço.'); } };
  const reenviar = (s?: SignatarioLinha) => fazer(s?.id ?? 'todos', async () => { await gerirContrato({ acao: 'reenviar', contrato_id: c.id, ...(s && { signatario_id: s.id }) }); toast.success(s ? `Aviso reenviado para ${s.nome}.` : 'Aviso reenviado para quem falta.'); });
  const gerarLink = (s: SignatarioLinha) => fazer(s.id, async () => { await gerirContrato({ acao: 'gerar_link', contrato_id: c.id, signatario_id: s.id }); toast.success('Link gerado. Ele é pessoal: envie só para quem vai assinar.'); });
  const pendente = (s: SignatarioLinha) => aberto && (s.status === 'aguardando' || s.status === 'visualizado');
  const pdf = (titulo: string, caminho: string, nome: string) => (
    <div className="flex items-center gap-2 rounded-lg border p-3 text-sm"><FileText className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{titulo}</span>
      <Button variant="outline" size="sm" disabled={ocupado === caminho} onClick={() => abrir(caminho)}><ExternalLink className="mr-1 h-4 w-4" />Ver</Button>
      <Button variant="outline" size="sm" disabled={ocupado === caminho} onClick={() => baixar(caminho, nome)}><Download className="mr-1 h-4 w-4" />Baixar</Button></div>
  );

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="pr-8 text-left"><SheetTitle>{c.titulo}</SheetTitle><SheetDescription>{cooperativa} · {TIPOS_CONTRATO[c.tipo]}</SheetDescription></SheetHeader>
        <div className="space-y-6 pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge variant={BADGE_CONTRATO[st][0]}>{BADGE_CONTRATO[st][1]}</Badge>{c.is_sandbox && <SeloSandbox />}
            <span className="text-sm text-muted-foreground">Enviado em {quando(c.sent_at)}{c.completed_at && ` · Concluído em ${quando(c.completed_at)}`}</span></div>
          {c.ultimo_erro && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm">{c.ultimo_erro}</p>}
          {c.descricao && <p className="text-sm">{c.descricao}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={sincronizando} onClick={onSincronizar}>{sincronizando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Atualizar status</Button>
            {aberto && c.signatarios.some((s) => pendente(s) && s.entrega !== 'link') && <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => reenviar()}><Mail className="mr-2 h-4 w-4" />Reenviar aviso a quem falta</Button>}
            {aberto && <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={onCancelar}><XCircle className="mr-2 h-4 w-4" />Cancelar contrato</Button>}
          </div>
          {c.sincronizado_em && <p className="-mt-3 text-xs text-muted-foreground">Situação conferida em {quando(c.sincronizado_em)}</p>}

          <section className="space-y-2"><h3 className="font-semibold">Arquivos</h3>
            {c.caminho_original && pdf('PDF original', c.caminho_original, `${c.titulo}.pdf`)}
            {c.caminho_assinado ? pdf('PDF assinado', c.caminho_assinado, `${c.titulo} - assinado.pdf`) : <p className="text-sm text-muted-foreground">O PDF assinado aparece aqui quando todos concluírem.</p>}
          </section>

          <section className="space-y-2"><h3 className="font-semibold">Signatários</h3>
            {c.signatarios.map((s) => (
              <div key={s.id} className="space-y-2 rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><div className="font-medium">{c.parametros.em_ordem && `${s.ordem}. `}{s.nome}</div><div className="break-all text-muted-foreground">{ACOES[s.acao]} · {s.entrega === 'email' ? s.email : s.entrega === 'link' ? 'recebe o link por você' : `${ENTREGAS[s.entrega]} ${s.telefone}`}</div>
                    {s.verificacao && <div className="text-muted-foreground">Verificação: {VERIFICACOES[s.verificacao]}</div>}</div>
                  <Badge variant={BADGE_SIGNATARIO[s.status][0]}>{BADGE_SIGNATARIO[s.status][1]}</Badge>
                </div>
                <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">{s.visualizado_em && <span>Visualizou em {quando(s.visualizado_em)}</span>}{s.assinado_em && <span>Concluiu em {quando(s.assinado_em)}</span>}{s.recusado_em && <span>Recusou em {quando(s.recusado_em)}</span>}</div>
                {s.motivo_recusa && <p className="text-destructive">Motivo: {s.motivo_recusa}</p>}
                {s.falha_entrega && <p className="text-destructive">O aviso não chegou: {s.falha_entrega}</p>}
                {pendente(s) && <div className="flex flex-wrap gap-2">
                  {s.link_assinatura ? <><Button variant="outline" size="sm" onClick={() => copiar(s.link_assinatura!)}><Copy className="mr-1 h-4 w-4" />Copiar link</Button><Button variant="outline" size="sm" asChild><a href={s.link_assinatura} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Abrir link</a></Button></>
                    : <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => gerarLink(s)}>{ocupado === s.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Link2 className="mr-1 h-4 w-4" />}Gerar link</Button>}
                  {s.entrega !== 'link' && <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => reenviar(s)}><Mail className="mr-1 h-4 w-4" />Reenviar aviso</Button>}
                </div>}
              </div>
            ))}
          </section>

          <section className="space-y-2"><h3 className="font-semibold">Opções usadas no envio</h3>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{linhas(c.parametros, c.prazo_em).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b py-1"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words text-right">{v}</dd></div>)}</dl>
          </section>

          <section className="space-y-2"><h3 className="font-semibold">Histórico</h3>
            {eventos.isError ? <p className="text-sm text-destructive">Não foi possível carregar o histórico.</p> : !eventos.data ? <p className="text-sm text-muted-foreground">Carregando...</p>
              : <ul className="space-y-1 text-sm">{eventos.data.map((e) => <li key={e.id} className="flex flex-wrap gap-x-2"><span className="tabular-nums text-muted-foreground">{quando(e.created_at)}</span><span>{EVENTOS[e.tipo] ?? e.tipo}{e.detalhe && `: ${e.detalhe}`}</span>{e.usuario_email && <span className="text-muted-foreground">por {e.usuario_email}</span>}{e.erro && <span className="text-destructive">(não processado)</span>}</li>)}</ul>}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
