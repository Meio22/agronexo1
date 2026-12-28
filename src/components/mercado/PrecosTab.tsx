import { useMemo, useState } from 'react';
import { ExternalLink, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusPill } from '@/components/ui/StatusPill';
import { db, dia, porcento, real, type DadosMapa, type PrecoNoMapa } from '@/hooks/useMapaOportunidades';
import { competitividade, diasAntes, mesmaUnidade, resumoPrecos, TIPOS_PRECO, variacao, type TipoPreco } from '@/lib/mercado';
import { todaySaoPaulo } from '@/lib/contractInForce';

export default function PrecosTab({ dados, onRegistrar, onPesquisar, onMudou }: { dados: DadosMapa; onRegistrar: (produto?: string) => void; onPesquisar: (produto?: string) => void; onMudou: () => void }) {
  const cont = (t: TipoPreco) => dados.precos.filter((p) => p.tipo === t && p.dentro).length;
  const [tipo, setTipo] = useState<TipoPreco>(() => (['varejo', 'atacado', 'referencia'] as const).reduce((a, b) => (cont(b) > cont(a) ? b : a)));
  const [dias, setDias] = useState('90'), [cat, setCat] = useState('todas'), [aberto, setAberto] = useState<string | null>(null);
  const categorias = useMemo(() => [...new Set(dados.precos.filter((p) => p.tipo !== 'referencia').map((p) => p.categoria!))].sort(), [dados.precos]);
  const linhas = useMemo(() => {
    const desde = diasAntes(todaySaoPaulo(), Number(dias));
    return dados.produtos.map((p) => {
      const l = dados.precos.filter((x) => x.product_id === p.id && x.tipo === tipo && x.dentro && (tipo === 'referencia' || cat === 'todas' || x.categoria === cat) && mesmaUnidade(x.unidade_produto, p.unit));
      const r = resumoPrecos(l, desde), preco = Number(p.price_per_unit) > 0 ? Number(p.price_per_unit) : null;
      return { p, r, preco, dif: r ? variacao(preco, r.media) : null, c: competitividade(preco, r?.media, tipo), total: dados.precos.filter((x) => x.product_id === p.id).length };
    }).sort((a, b) => Number(!!b.r) - Number(!!a.r) || a.p.name.localeCompare(b.p.name, 'pt-BR'));
  }, [dados, tipo, dias, cat]);
  const produtoAberto = dados.produtos.find((p) => p.id === aberto);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-end gap-3 md:flex md:flex-wrap">
        <div><Label htmlFor="pr-tipo">Comparar com</Label><Select value={tipo} onValueChange={(t) => setTipo(t as TipoPreco)}><SelectTrigger id="pr-tipo" className="md:w-40"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TIPOS_PRECO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
        <div><Label htmlFor="pr-dias">Preços dos últimos</Label><Select value={dias} onValueChange={setDias}><SelectTrigger id="pr-dias" className="md:w-36"><SelectValue /></SelectTrigger><SelectContent>{['30', '90', '180', '365'].map((d) => <SelectItem key={d} value={d}>{d} dias</SelectItem>)}</SelectContent></Select></div>
        <div><Label htmlFor="pr-cat">Categoria</Label><Select value={cat} onValueChange={setCat} disabled={tipo === 'referencia'}><SelectTrigger id="pr-cat" className="md:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem>{categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
        <div className="col-span-2 flex flex-wrap gap-2 md:ml-auto"><Button variant="outline" onClick={() => onPesquisar()}><Sparkles />Pesquisar com IA</Button><Button onClick={() => onRegistrar()}><Plus />Registrar preço</Button></div>
      </div>
      <p className="text-sm text-muted-foreground">{tipo === 'varejo' ? 'No varejo, a diferença é a margem que sobra para a loja revender. A partir de 25% ela é boa; de 10% a 25%, apertada.' : tipo === 'atacado' ? 'No atacado, até 5% de diferença conta como preço na média do mercado.' : 'Referências externas (médias e boletins) não entram na média do território.'} {tipo !== 'referencia' && 'Vale o último preço de cada local dentro do território.'}</p>
      {!linhas.length ? <p className="rounded-[10px] border bg-card p-8 text-center text-muted-foreground">Nenhum produto ativo. Cadastre os produtos em Vendas, na aba Produtos.</p> : (
        <div className="rounded-[10px] border bg-card" role="table" aria-label="Preço da cooperativa e do mercado">
          <div role="row" className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_6rem_minmax(0,1.5fr)_9rem] gap-3 border-b px-4 py-2 text-xs font-bold text-muted-foreground lg:grid">{['Produto', 'Cooperativa', tipo === 'referencia' ? 'Média da referência' : 'Média do território', 'Menor e maior', 'Diferença', 'Competitividade', 'Preços'].map((t) => <span role="columnheader" key={t}>{t}</span>)}</div>
          {linhas.map(({ p, r, preco, dif, c, total }) => (
            <div role="row" key={p.id} className="grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b px-4 py-3 text-sm last:border-b-0 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_6rem_minmax(0,1.5fr)_9rem]">
              <span role="cell" className="font-bold">{p.name} <span className="font-normal text-muted-foreground">({p.unit})</span></span>
              <span role="cell" className="tabular-nums"><Rot>Cooperativa</Rot>{preco ? real(preco) : 'Sem preço'}</span>
              <span role="cell" className="tabular-nums"><Rot>Média</Rot>{r ? <>{real(r.media)}<span className="block text-xs text-muted-foreground">{r.locais} {tipo === 'referencia' ? (r.locais === 1 ? 'fonte' : 'fontes') : r.locais === 1 ? 'local' : 'locais'}</span></> : '—'}</span>
              <span role="cell" className="tabular-nums"><Rot>Menor e maior</Rot>{r ? (r.menor === r.maior ? real(r.menor) : `${real(r.menor)} a ${real(r.maior)}`) : '—'}</span>
              <span role="cell" className="tabular-nums"><Rot>Diferença</Rot>{dif == null ? '—' : porcento(dif)}</span>
              <span role="cell"><StatusPill tone={c.tom}>{c.texto}</StatusPill>{c.margem != null && <span className="mt-1 block text-xs text-muted-foreground">margem de {c.margem.toFixed(0)}%</span>}</span>
              <span role="cell" className="col-span-2 flex gap-2 lg:col-span-1">{total ? <Button variant="outline" size="sm" onClick={() => setAberto(p.id)}>Ver {total}</Button> : null}<Button variant="ghost" size="sm" aria-label={`Registrar preço de ${p.name}`} onClick={() => onRegistrar(p.id)}><Plus /><span className="lg:hidden">Registrar</span></Button></span>
            </div>))}
        </div>)}
      {produtoAberto && <Levantados nome={produtoAberto.name} unit={produtoAberto.unit} precos={dados.precos.filter((x) => x.product_id === aberto)} onFechar={() => setAberto(null)} onMudou={onMudou} />}
    </div>
  );
}
const Rot = ({ children }: { children: React.ReactNode }) => <span className="block text-xs text-muted-foreground lg:hidden">{children}</span>;

function Levantados({ nome, unit, precos, onFechar, onMudou }: { nome: string; unit: string; precos: PrecoNoMapa[]; onFechar: () => void; onMudou: () => void }) {
  const [certeza, setCerteza] = useState<string | null>(null);
  const apagar = async (id: string) => {
    const { error } = await db.from('mercado_precos').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    toast.success('Preço apagado.'); setCerteza(null); onMudou();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Preços levantados: {nome}</DialogTitle><DialogDescription>Do mais recente para o mais antigo, com a fonte de cada um.</DialogDescription></DialogHeader>
        {!precos.length && <p className="text-sm text-muted-foreground">Nenhum preço registrado.</p>}
        <ul className="divide-y">{precos.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div className="min-w-0 space-y-1">
              <p><b className="tabular-nums">{real(Number(p.preco_unitario))}/{p.unidade_produto}</b> {(Number(p.quantidade) !== 1 || !mesmaUnidade(p.unidade, p.unidade_produto)) && <span className="text-muted-foreground">({real(Number(p.preco))} por {Number(p.quantidade).toLocaleString('pt-BR')} {p.unidade})</span>}</p>
              <p>{[p.estabelecimento, p.cidade && `${p.cidade}/${p.uf}`].filter(Boolean).join(', ') || 'Sem local'}</p>
              <p className="text-xs text-muted-foreground">Fonte: {p.fonte_url ? <a href={p.fonte_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">{p.fonte}<ExternalLink className="h-3 w-3" /></a> : p.fonte}. Coletado em {dia(p.data_coleta)}{p.data_referencia !== p.data_coleta && `, preço de ${dia(p.data_referencia)}`}.</p>
              <div className="flex flex-wrap gap-1"><StatusPill tone="neutral">{TIPOS_PRECO[p.tipo]}</StatusPill>{p.origem === 'ia' && <StatusPill tone="brand">Achado pela IA, conferido</StatusPill>}{!p.dentro && <StatusPill tone="warn">Fora do território</StatusPill>}{!mesmaUnidade(p.unidade_produto, unit) && <StatusPill tone="warn">Unidade antiga do produto</StatusPill>}</div>
            </div>
            {certeza === p.id ? <span className="flex shrink-0 gap-1"><Button size="sm" variant="destructive" onClick={() => apagar(p.id)}>Apagar</Button><Button size="sm" variant="ghost" onClick={() => setCerteza(null)}>Manter</Button></span>
              : <Button size="icon" variant="ghost" aria-label="Apagar este preço" onClick={() => setCerteza(p.id)}><Trash2 /></Button>}
          </li>))}</ul>
      </DialogContent>
    </Dialog>
  );
}
