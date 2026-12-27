import { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useDestinatarios, useEnviarAviso, useOpcoesGrupo, useWhatsAppLigado } from '@/hooks/useAvisos';
import { GRUPOS, LINKS_APP, alcance, avisoVazio, cooperados, erroDoAviso, nomeGrupo, precisaEscolher, type RascunhoAviso, type TipoGrupo } from '@/lib/avisos';
import { chamarFuncao } from '@/lib/ia';
import { normalizeProductName } from '@/utils/productKey';

const campoSelect = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const MAX = 700;

export function AvisoForm({ org, inicial, aoEnviar }: { org: string; inicial: Partial<RascunhoAviso>; aoEnviar: (id: string, whatsapp: number) => void }) {
  const { toast } = useToast();
  const [a, setA] = useState(() => avisoVazio(inicial));
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [antes, setAntes] = useState<string | null>(null);
  const { data: opcoes = {} } = useOpcoesGrupo(org);
  const destinatarios = useDestinatarios(org, a);
  const { data: whats, isPending: vendoWhats } = useWhatsAppLigado(org);
  const { enviar, reler } = useEnviarAviso(org);

  const todos = destinatarios.data ?? [], lista = a.tipo === 'members' ? todos.filter((p) => a.ids.includes(p.id)) : todos;
  const r = alcance(lista, a), pronto = destinatarios.isSuccess && !(precisaEscolher(a.tipo) && !a.valor);
  const mudar = (p: Partial<RascunhoAviso>) => { setErro(''); setA((x) => ({ ...x, ...p })); };
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const x = destinatarios.isError ? 'Não foi possível carregar os cooperados. Tente de novo.' : !destinatarios.isSuccess ? 'Aguarde o grupo carregar.' : erroDoAviso(a, lista);
    setErro(x ?? '');
    if (x) return;
    if (!confirm(`Enviar "${a.titulo.trim()}" para ${cooperados(new Set(lista.filter((p) => (a.app && p.app) || (a.whatsapp && p.whatsapp))).size)}? Depois de enviado, não dá para cancelar.`)) return;
    setEnviando(true);
    try {
      const res = await enviar(a, nomeGrupo(a, opcoes));
      toast({ title: 'Aviso enviado', description: res.warning ?? [res.push?.recipients ? `${res.push.recipients} pelo app` : '', res.whatsapp ? `${res.whatsapp} na fila do WhatsApp` : ''].filter(Boolean).join(' e ') });
      await reler();
      aoEnviar(res.campaign.id, res.whatsapp ?? 0);
    } catch (x) { setErro((x as Error).message); } finally { setEnviando(false); }
  };
  const revisar = async () => {
    setErro(''); setRevisando(true);
    try {
      const r = await chamarFuncao<{ texto: string }>('ia', { action: 'revisar_aviso', organization_id: org, titulo: a.titulo, texto: a.texto });
      setAntes(a.texto); mudar({ texto: r.texto });
    } catch (x) { setErro((x as Error).message); } finally { setRevisando(false); }
  };
  const q = normalizeProductName(busca);
  return (
    <Card>
      <CardHeader><CardTitle>Novo aviso</CardTitle><CardDescription>Escreva como a cooperativa fala com os cooperados: claro, próximo e em frases curtas.</CardDescription></CardHeader>
      <CardContent>
        <form noValidate onSubmit={salvar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="av-titulo">Título</Label><Input id="av-titulo" maxLength={80} value={a.titulo} onChange={(e) => mudar({ titulo: e.target.value })} placeholder="Ex.: Assembleia neste sábado" /></div>
            <div className="space-y-2"><Label htmlFor="av-grupo">Para quem</Label>
              <select id="av-grupo" className={campoSelect} value={a.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoGrupo, valor: '', ids: [] })}>{GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select></div>
            {precisaEscolher(a.tipo) && (
              <div className="space-y-2"><Label htmlFor="av-valor">Qual</Label>
                <select id="av-valor" className={campoSelect} value={a.valor} onChange={(e) => mudar({ valor: e.target.value })}>
                  <option value="">{opcoes[a.tipo]?.length ? 'Escolha' : 'Nenhuma opção cadastrada'}</option>
                  {opcoes[a.tipo]?.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </select></div>
            )}
            <div className="space-y-2"><Label htmlFor="av-link">Ao tocar no aviso, abrir</Label>
              <select id="av-link" className={campoSelect} value={a.link} onChange={(e) => mudar({ link: e.target.value })}>{LINKS_APP.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
          </div>
          {a.tipo === 'members' && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Cooperados ({a.ids.length} escolhidos)</legend>
              <Input aria-label="Buscar cooperado" placeholder="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <div className="max-h-64 overflow-y-auto rounded-md border p-2">
                {todos.filter((p) => !q || normalizeProductName(p.nome).includes(q)).map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded p-2 text-sm hover:bg-muted">
                    <Checkbox checked={a.ids.includes(p.id)} onCheckedChange={(v) => mudar({ ids: v ? [...a.ids, p.id] : a.ids.filter((x) => x !== p.id) })} />{p.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="space-y-2"><Label htmlFor="av-texto">Mensagem</Label><Textarea id="av-texto" rows={5} maxLength={MAX} value={a.texto} readOnly={revisando} onChange={(e) => { setAntes(null); mudar({ texto: e.target.value }); }} /><div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={revisando || a.texto.trim().length < 10} onClick={() => void revisar()}><Sparkles className="mr-2 h-4 w-4" />{revisando ? 'Revisando...' : 'Revisar com IA'}</Button>{antes !== null && <Button type="button" variant="ghost" size="sm" onClick={() => { mudar({ texto: antes }); setAntes(null); }}>Voltar ao meu texto</Button>}<p className="ml-auto text-xs text-muted-foreground">{a.texto.length} de {MAX}</p></div></div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Canais</legend>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={a.app} onCheckedChange={(v) => mudar({ app: !!v })} />App do cooperado</label>
            <label className={`flex items-center gap-2 text-sm ${whats ? '' : 'text-muted-foreground'}`}><Checkbox checked={a.whatsapp} disabled={!whats} onCheckedChange={(v) => mudar({ whatsapp: !!v })} />WhatsApp da cooperativa</label>
            {!whats && !vendoWhats && <p className="text-xs text-muted-foreground">O WhatsApp da cooperativa ainda não está conectado. Depois de enviar pelo app, você pode abrir a conversa de cada pessoa com o texto pronto, em Avisos enviados.</p>}
          </fieldset>
          <p className="rounded-md bg-muted p-3 text-sm" aria-live="polite">
            {destinatarios.isError ? 'Não foi possível carregar os cooperados deste grupo.' : !pronto ? 'Escolha quem vai receber.' : lista.length === 0 ? 'Nenhum cooperado neste grupo.' : (
              <><b>{cooperados(lista.length)}</b> neste grupo: {[a.app && `${r.app} ${r.app === 1 ? 'recebe' : 'recebem'} pelo app`, a.whatsapp && `${r.whatsapp} pelo WhatsApp`].filter(Boolean).join(' e ') || 'escolha um canal'}.{(a.app || a.whatsapp) && r.fora > 0 && ` ${r.fora === 1 ? '1 fica' : `${r.fora} ficam`} sem receber${a.whatsapp ? '.' : `, porque ainda não ${r.fora === 1 ? 'tem' : 'têm'} acesso ao app.`}`}</>
            )}
          </p>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          <Button type="submit" disabled={enviando || revisando}><Send className="mr-2 h-4 w-4" />{enviando ? 'Enviando...' : 'Enviar aviso'}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
