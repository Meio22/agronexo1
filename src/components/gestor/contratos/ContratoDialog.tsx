import { useRef, useState } from 'react';
import { ChevronDown, FileText, Loader2, MousePointerClick, Send, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { Coop } from '@/hooks/useCobrancas';
import { baixarPdf, Contrato, gravarContrato, StatusAutentique, subirPdf } from '@/hooks/useContratos';
import { Parametros, PARAMETROS_PADRAO, problemaContrato, problemaPdf, separarEmails, Signatario, TipoContrato, TIPOS_CONTRATO } from '@/lib/contratoAssinatura';
import { PosicoesDialog } from './PosicoesDialog';
import { dia } from './rotulos';
import { SeloSandbox } from './SeloSandbox';
import { novoSignatario, SignatariosForm } from './SignatariosForm';

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
type Origem = { tipo: 'novo'; arquivo: File } | { tipo: 'contrato'; id: string } | { tipo: 'rascunho' } | null;

export function ContratoDialog({ coops, contratos, rascunho, status, onClose }: { coops: Coop[]; contratos: Contrato[]; rascunho: Contrato | null; status?: StatusAutentique; onClose: () => void }) {
  const [id] = useState(() => rascunho?.id ?? crypto.randomUUID());
  const [f, setF] = useState({ organization_id: rascunho?.organization_id ?? '', titulo: rascunho?.titulo ?? '', descricao: rascunho?.descricao ?? '', tipo: (rascunho?.tipo ?? 'prestacao_servicos') as TipoContrato });
  const [p, setP] = useState<Parametros>({ ...PARAMETROS_PADRAO, ...rascunho?.parametros });
  const [copias, setCopias] = useState(p.copias.join(', '));
  const [acomp, setAcomp] = useState(p.acompanhantes.join(', '));
  const [signatarios, setSignatarios] = useState<Signatario[]>(() => rascunho?.signatarios.length
    ? rascunho.signatarios.map(({ nome, email, telefone, cpf, acao, entrega, verificacao, posicoes }) => ({ nome, email, telefone, cpf, acao, entrega, verificacao, posicoes })) : [novoSignatario()]);
  const [origem, setOrigem] = useState<Origem>(rascunho?.caminho_original ? { tipo: 'rascunho' } : null);
  const [papel, setPapel] = useState<Blob | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [ocupado, setOcupado] = useState<'salvar' | 'enviar' | null>(null);
  const [erro, setErro] = useState('');
  const seletor = useRef<HTMLInputElement>(null);
  const enviado = useRef<{ arquivo: File; caminho: string } | null>(null);

  const mudar = (x: Partial<Parametros>) => setP({ ...p, ...x });
  const modelos = contratos.filter((c) => c.caminho_original && c.id !== id);
  const trocarPdf = (o: Origem) => {
    setOrigem(o); setErro('');
    // As posições valem para o papel anterior
    if (signatarios.some((s) => s.posicoes.length)) { setSignatarios(signatarios.map((s) => ({ ...s, posicoes: [] }))); toast.info('O PDF mudou. Posicione as assinaturas de novo.'); }
  };
  const escolher = (a: File | undefined) => {
    if (!a) return;
    const x = problemaPdf(a);
    if (x) setErro(x); else { trocarPdf({ tipo: 'novo', arquivo: a }); if (!f.titulo.trim()) setF({ ...f, titulo: a.name.replace(/\.pdf$/i, '').slice(0, 200) }); }
  };
  const nomePdf = origem?.tipo === 'novo' ? origem.arquivo.name : origem?.tipo === 'rascunho' ? rascunho!.nome_arquivo || 'contrato.pdf' : origem ? contratos.find((c) => c.id === origem.id)?.nome_arquivo || 'contrato.pdf' : '';

  const posicionar = async () => {
    setAbrindo(true); setErro('');
    try { setPapel(origem!.tipo === 'novo' ? origem!.arquivo : await baixarPdf(origem!.tipo === 'rascunho' ? rascunho!.caminho_original! : contratos.find((c) => c.id === (origem as { id: string }).id)!.caminho_original!)); }
    catch (e: any) { setErro(e.message); } finally { setAbrindo(false); }
  };

  const gravar = async (acao: 'salvar' | 'enviar') => {
    const parametros = { ...p, copias: separarEmails(copias), acompanhantes: separarEmails(acomp) };
    const x = !f.organization_id ? 'Escolha a cooperativa.' : acao === 'salvar' ? (f.titulo.trim() ? null : 'Informe o título para salvar o rascunho.')
      : !origem ? 'Escolha o PDF do contrato.' : problemaContrato({ titulo: f.titulo, parametros, signatarios });
    if (x) { setErro(x); return; }
    setOcupado(acao); setErro('');
    try {
      let arquivo: Record<string, string> | null = null;
      if (origem?.tipo === 'contrato') arquivo = { de_contrato: origem.id };
      if (origem?.tipo === 'novo') {
        if (enviado.current?.arquivo !== origem.arquivo) enviado.current = { arquivo: origem.arquivo, caminho: await subirPdf(id, origem.arquivo) };
        arquivo = { caminho: enviado.current.caminho, nome: origem.arquivo.name.slice(0, 200) };
      }
      const r = await gravarContrato({ acao, contrato_id: id, ...f, arquivo, parametros, signatarios: signatarios.map((s) => ({ ...s, email: s.email || null, telefone: s.telefone || null, cpf: s.cpf || null })) });
      if (acao === 'salvar' && !r.recuperado) toast.success('Rascunho salvo.');
      else if (r.recuperado) toast.info('O envio anterior tinha dado certo. O contrato já está com os signatários, sem as mudanças feitas agora.', { duration: 12000 });
      else toast.success(r.sandbox ? 'Contrato enviado em modo de teste.' : 'Contrato enviado para assinatura.');
      onClose();
    } catch (e: any) { setErro(e.message); setOcupado(null); }
  };
  const marcar = (k: keyof Parametros, texto: string, ajuda?: string, travado = false) => (
    <div className="flex items-start gap-2"><Checkbox id={`c-${k}`} className="mt-0.5" checked={travado || !!p[k]} disabled={travado} onCheckedChange={(v) => mudar({ [k]: v === true })} /><Label htmlFor={`c-${k}`} className="font-normal leading-snug">{texto}{ajuda && <span className="block text-xs text-muted-foreground">{ajuda}</span>}</Label></div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && !ocupado && onClose()}>
      <DialogContent className="flex max-h-[95vh] max-w-3xl flex-col" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle className="flex flex-wrap items-center gap-2">Enviar Contrato {status?.sandbox && <SeloSandbox />}</DialogTitle>
          <DialogDescription>{status?.sandbox ? 'Modo de teste: não gasta créditos e não tem valor legal. Não use documentos reais. A Autentique apaga os testes depois de alguns dias.' : 'Os signatários recebem o contrato assim que você enviar.'}</DialogDescription></DialogHeader>
        <div className="relative -mx-1 min-h-0 flex-1 space-y-6 overflow-y-auto px-1">
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label htmlFor="c-org">Cooperativa</Label><Select value={f.organization_id} onValueChange={(v) => setF({ ...f, organization_id: v })}><SelectTrigger id="c-org"><SelectValue placeholder="Escolha a cooperativa" /></SelectTrigger><SelectContent>{coops.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="c-pdf">PDF do contrato (até 20 MB)</Label>
              <input ref={seletor} id="c-pdf" type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
              {origem && <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-sm"><FileText className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{nomePdf}</span></div>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => seletor.current?.click()}><Upload className="mr-2 h-4 w-4" />{origem ? 'Trocar PDF' : 'Escolher PDF'}</Button>
                {modelos.length > 0 && <Select value={origem?.tipo === 'contrato' ? origem.id : ''} onValueChange={(v) => trocarPdf({ tipo: 'contrato', id: v })}><SelectTrigger className="w-72" aria-label="Usar o PDF de outro contrato"><SelectValue placeholder="Ou use o PDF de outro contrato" /></SelectTrigger><SelectContent>{modelos.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo} ({dia(c.created_at)})</SelectItem>)}</SelectContent></Select>}
              </div>
            </div>
            <div><Label htmlFor="c-titulo">Título</Label><Input id="c-titulo" value={f.titulo} maxLength={200} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></div>
            <div><Label htmlFor="c-tipo">Tipo</Label><Select value={f.tipo} onValueChange={(v) => setF({ ...f, tipo: v as TipoContrato })}><SelectTrigger id="c-tipo"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TIPOS_CONTRATO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            <div className="sm:col-span-2"><Label htmlFor="c-desc">Descrição interna (opcional)</Label><Input id="c-desc" value={f.descricao} maxLength={2000} placeholder="Só aparece aqui. Não vai para os signatários" onChange={(e) => setF({ ...f, descricao: e.target.value })} /></div>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold">Quem assina</h3>
            {marcar('em_ordem', 'Assinar em ordem', 'Cada pessoa só pode assinar depois da anterior.')}
            <SignatariosForm lista={signatarios} emOrdem={p.em_ordem} onChange={(l) => { setSignatarios(l); setErro(''); }} />
            <Button type="button" variant="outline" size="sm" disabled={!origem || abrindo} onClick={posicionar}>{abrindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MousePointerClick className="mr-2 h-4 w-4" />}Posicionar assinaturas no papel (opcional)</Button>
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            <h3 className="font-semibold sm:col-span-3">Mensagem e prazo</h3>
            <div className="sm:col-span-3"><Label htmlFor="c-msg">Mensagem no e-mail (opcional)</Label><Textarea id="c-msg" rows={3} maxLength={2000} value={p.mensagem} onChange={(e) => mudar({ mensagem: e.target.value })} /></div>
            <div><Label htmlFor="c-prazo">Assinar até (opcional)</Label><Input id="c-prazo" type="date" min={hoje()} value={p.prazo ?? ''} onChange={(e) => mudar({ prazo: e.target.value || null, ...(!e.target.value && { avisar_dias_antes: null }) })} /></div>
            <div><Label htmlFor="c-aviso">Avisar antes do prazo</Label><Select value={String(p.avisar_dias_antes ?? 0)} disabled={!p.prazo} onValueChange={(v) => mudar({ avisar_dias_antes: +v || null })}><SelectTrigger id="c-aviso"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="0">Não avisar</SelectItem>{[1, 2, 3, 5, 7, 15, 30].map((n) => <SelectItem key={n} value={String(n)}>{n === 1 ? '1 dia antes' : `${n} dias antes`}</SelectItem>)}</SelectContent></Select></div>
            <div><Label htmlFor="c-lembrete">Lembrete por e-mail</Label><Select value={p.lembrete ?? 'nao'} onValueChange={(v) => mudar({ lembrete: v === 'nao' ? null : v as 'DAILY' | 'WEEKLY' })}><SelectTrigger id="c-lembrete"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="nao">Sem lembrete</SelectItem><SelectItem value="DAILY">Todo dia, até 7 vezes</SelectItem><SelectItem value="WEEKLY">Toda semana, até 4 vezes</SelectItem></SelectContent></Select></div>
          </section>

          <Collapsible>
            <CollapsibleTrigger asChild><Button type="button" variant="ghost" className="px-0 hover:bg-transparent"><ChevronDown className="mr-2 h-4 w-4" />Mais opções</Button></CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {marcar('pode_recusar', 'Permitir recusar', p.lembrete ? 'Com lembrete, a Autentique sempre permite recusar.' : undefined, !!p.lembrete)}
                {(p.pode_recusar || p.lembrete) && marcar('parar_se_recusar', 'Parar se alguém recusar')}
                {marcar('exigir_leitura', 'Só assinar depois de rolar o contrato até o fim')}
                {marcar('dispensar_cpf', 'Não pedir o CPF de quem assina')}
                {marcar('dispensar_nascimento', 'Não pedir a data de nascimento')}
                {marcar('pagina_auditoria', 'Incluir a página final com os dados das assinaturas')}
                {marcar('avisar_assinatura', 'Avisar cada pessoa quando ela assinar')}
                {marcar('avisar_conclusao', 'Avisar todos quando o contrato for concluído')}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label htmlFor="c-rodape">Rodapé da Autentique</Label><Select value={p.rodape ?? 'nao'} onValueChange={(v) => mudar({ rodape: v === 'nao' ? null : v as Parametros['rodape'] })}><SelectTrigger id="c-rodape"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="nao">Padrão da conta</SelectItem><SelectItem value="BOTTOM">Embaixo</SelectItem><SelectItem value="LEFT">À esquerda</SelectItem><SelectItem value="RIGHT">À direita</SelectItem></SelectContent></Select></div>
                <div><Label htmlFor="c-copias">Cópia ao concluir</Label><Input id="c-copias" placeholder="E-mails separados por vírgula" value={copias} onChange={(e) => setCopias(e.target.value)} /></div>
                <div className="sm:col-span-2"><Label htmlFor="c-acomp">Acompanhantes (só no plano Profissional da Autentique)</Label><Input id="c-acomp" placeholder="E-mails separados por vírgula. Veem o andamento, mas não assinam" value={acomp} onChange={(e) => setAcomp(e.target.value)} /></div>
                {acomp.trim() && marcar('avisar_acompanhantes', 'Avisar os acompanhantes a cada assinatura')}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={!!ocupado} onClick={onClose}>Fechar</Button>
          <Button variant="outline" disabled={!!ocupado} onClick={() => gravar('salvar')}>{ocupado === 'salvar' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar rascunho</Button>
          <Button disabled={!!ocupado || !!status?.erro} onClick={() => gravar('enviar')}>{ocupado === 'enviar' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}{ocupado === 'enviar' ? 'Enviando...' : status?.sandbox ? 'Enviar em teste' : 'Enviar para assinatura'}</Button>
        </DialogFooter>
        {papel && <PosicoesDialog pdf={papel} signatarios={signatarios} onClose={() => setPapel(null)} onSalvar={(l) => { setSignatarios(signatarios.map((s, i) => ({ ...s, posicoes: l[i] }))); setPapel(null); }} />}
      </DialogContent>
    </Dialog>
  );
}
