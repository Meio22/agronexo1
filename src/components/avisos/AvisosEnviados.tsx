import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusPill } from '@/components/ui/StatusPill';
import { useEnviarAviso, usePessoasAviso } from '@/hooks/useAvisos';
import { cooperados, linkWhatsApp, type AvisoEnviado, type PessoaAviso } from '@/lib/avisos';

const dataHora = (s: string) => new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const leitura = (p: PessoaAviso) => (p.lido ? { texto: `Leu em ${dataHora(p.lido)}`, tone: 'ok' as const } : p.app ? { texto: 'Ainda não leu', tone: 'warn' as const } : { texto: 'Não recebeu pelo app', tone: 'neutral' as const });
const WHATS = { pendente: 'WhatsApp na fila', enviando: 'WhatsApp sem confirmação', enviado: 'WhatsApp enviado', erro: 'WhatsApp falhou' };

function PessoasDialog({ aviso, onClose }: { aviso: AvisoEnviado; onClose: () => void }) {
  const { data, isError } = usePessoasAviso(aviso.id);
  const lista = [...(data ?? [])].sort((a, b) => Number(!!a.lido) - Number(!!b.lido));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{aviso.titulo}</DialogTitle><DialogDescription>Quem ainda não leu aparece primeiro. O botão abre a conversa no seu WhatsApp com o texto pronto; você confere e envia.</DialogDescription></DialogHeader>
        {isError ? <p className="text-sm text-destructive">Não foi possível carregar a lista.</p> : !data ? <p className="text-sm text-muted-foreground">Carregando...</p> : (
          <ul className="divide-y">
            {lista.map((p) => { const l = leitura(p); return (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="font-medium">{p.nome}</p><div className="mt-1 flex flex-wrap gap-1"><StatusPill tone={l.tone}>{l.texto}</StatusPill>{p.wa && <span title={p.erro ?? undefined}><StatusPill tone={p.wa === 'enviado' ? 'ok' : p.wa === 'pendente' ? 'neutral' : 'bad'}>{WHATS[p.wa]}</StatusPill></span>}</div></div>
                {!p.lido && p.wa !== 'enviado' && (p.whatsapp ? <Button asChild size="sm" variant="outline"><a href={linkWhatsApp(p.whatsapp, aviso.titulo, aviso.texto)} target="_blank" rel="noreferrer">WhatsApp<span className="sr-only"> de {p.nome}</span></a></Button> : <span className="text-xs text-muted-foreground">Sem telefone</span>)}
              </li>
            ); })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Manda a fila do WhatsApp em lotes pequenos enquanto a tela está aberta. */
function FilaWhatsApp({ aviso, org, comecar }: { aviso: AvisoEnviado; org: string; comecar: boolean }) {
  const { proximosWhatsApp, reler } = useEnviarAviso(org);
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState('');
  const ativo = useRef(false), vivo = useRef(true), iniciou = useRef(false);
  const rodar = async () => {
    if (ativo.current) return;
    ativo.current = true; setRodando(true); setErro('');
    try {
      let faltam = aviso.wa_pendentes;
      while (ativo.current && vivo.current && faltam > 0) {
        const r = await proximosWhatsApp(aviso.id);
        await reler();
        // Outra tela pode ter pego o restante
        if (r.enviados + r.erros === 0) break;
        faltam = r.pendentes;
      }
    } catch (e) { setErro((e as Error).message); } finally { ativo.current = false; setRodando(false); }
  };
  useEffect(() => { if (comecar && !iniciou.current) { iniciou.current = true; void rodar(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [comecar]);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-muted p-2 text-sm" aria-live="polite">
      <span>WhatsApp: {aviso.wa_enviados} de {aviso.wa} enviados{aviso.wa_erros > 0 && `, ${aviso.wa_erros} com falha`}.{rodando && ' Mantenha esta tela aberta.'}</span>
      {!rodando && aviso.wa_pendentes > 0 && <Button size="sm" variant="outline" onClick={() => void rodar()}>Continuar envio</Button>}
      {rodando && <Button size="sm" variant="outline" onClick={() => { ativo.current = false; }}>Pausar</Button>}
      {erro && <span role="alert" className="text-destructive">{erro}</span>}
    </div>
  );
}

export function AvisosEnviados({ org, avisos, enviarAgora }: { org: string; avisos: AvisoEnviado[]; enviarAgora: string | null }) {
  const [aberto, setAberto] = useState<AvisoEnviado | null>(null);
  return (
    <Card>
      <CardHeader><CardTitle>Avisos enviados</CardTitle><CardDescription>Do mais recente para o mais antigo. A leitura conta quem recebeu pelo app.</CardDescription></CardHeader>
      <CardContent>
        {avisos.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhum aviso enviado ainda.</p> : (
          <ul className="divide-y">
            {avisos.map((a) => (
              <li key={a.id} className="py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4"><p className="font-medium">{a.titulo}</p><span className="text-xs text-muted-foreground">{dataHora(a.criado)}</span></div>
                <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{a.texto}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{a.grupo ? `${a.grupo}: ` : ''}{cooperados(a.total)}, {a.canais.map((c) => (c === 'app' ? 'app' : 'WhatsApp')).join(' e ')}</span>
                  <span className="flex items-center gap-2">{a.app > 0 && <b className="tabular-nums">{a.lidos} de {a.app} leram</b>}<Button size="sm" variant="outline" onClick={() => setAberto(a)}>Ver pessoas<span className="sr-only"> de {a.titulo}</span></Button></span>
                </div>
                {a.app > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full bg-primary" style={{ width: `${(a.lidos / a.app) * 100}%` }} /></div>}
                {a.wa > 0 && <FilaWhatsApp aviso={a} org={org} comecar={enviarAgora === a.id} />}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {aberto && <PessoasDialog aviso={aberto} onClose={() => setAberto(null)} />}
    </Card>
  );
}
