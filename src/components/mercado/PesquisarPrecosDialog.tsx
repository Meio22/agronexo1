import { useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { db, real, type DadosMapa } from '@/hooks/useMapaOportunidades';
import { deduplicarPrecos, fatorUnidade, TIPOS_PRECO, type PropostaPreco } from '@/lib/mercado';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { erroFn } from '@/lib/prospeccao';

const MAX = 3;
type Linha = PropostaPreco & { marcada: boolean; data: string };

export default function PesquisarPrecosDialog({ dados, organizationId, produtoInicial, onFechar, onSalvo }: { dados: DadosMapa; organizationId: string; produtoInicial?: string; onFechar: () => void; onSalvo: () => void }) {
  const hoje = todaySaoPaulo(), c = dados.cidades[0];
  const [ids, setIds] = useState<string[]>(produtoInicial ? [produtoInicial] : []), [tipo, setTipo] = useState('varejo'), [cidade, setCidade] = useState(c?.nome ?? ''), [uf, setUf] = useState(c?.uf ?? '');
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [linhas, setLinhas] = useState<Linha[] | null>(null), [resumo, setResumo] = useState('');
  const muda = (i: number, x: Partial<Linha>) => { setErro(''); setLinhas((l) => l!.map((y, k) => (k === i ? { ...y, ...x } : y))); };

  const pesquisar = async () => {
    setErro(''); setOcupado(true); setLinhas(null);
    try {
      const { data, error } = await supabase.functions.invoke('prospeccao-ia', { body: { action: 'pesquisar_precos', organization_id: organizationId, product_ids: ids, tipo, cidade: cidade.trim(), uf } });
      if (error) throw new Error(await erroFn(error));
      const vindas = data.propostas as PropostaPreco[], novas = deduplicarPrecos(vindas, dados.precos.map((p) => ({ ...p, preco: Number(p.preco), quantidade: Number(p.quantidade) })));
      const partes = [`${data.fontes} ${data.fontes === 1 ? 'página encontrada' : 'páginas encontradas'} em ${data.pesquisas} ${data.pesquisas === 1 ? 'pesquisa' : 'pesquisas'}`];
      if (data.descartados) partes.push(`${data.descartados} sem comprovação ou repetidos, descartados`);
      if (vindas.length > novas.length) partes.push(`${vindas.length - novas.length} já registrados`);
      setResumo(partes.join('; ') + '.');
      setLinhas(novas.map((p) => ({ ...p, marcada: false, data: p.data_referencia ?? '' })));
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); }
  };
  const marcadas = linhas?.filter((l) => l.marcada) ?? [];
  const salvar = async () => {
    if (marcadas.some((l) => !l.data || l.data > hoje)) return setErro('Informe a data do preço nos itens marcados. Abra a fonte para conferir.');
    setOcupado(true);
    const { error } = await db.from('mercado_precos').insert(marcadas.map((l) => ({
      organization_id: organizationId, product_id: l.product_id, estabelecimento: l.estabelecimento, cidade: l.cidade, uf: l.uf, tipo: l.tipo, preco: l.preco, quantidade: l.quantidade, unidade: l.unidade,
      fator: fatorUnidade(l.unidade, dados.produtos.find((p) => p.id === l.product_id)!.unit), unidade_produto: dados.produtos.find((p) => p.id === l.product_id)!.unit,
      fonte: l.fonte, fonte_url: l.fonte_url, trecho: l.trecho, data_coleta: hoje, data_referencia: l.data, origem: 'ia',
    })));
    setOcupado(false);
    if (error) return setErro(error.code === '23505' ? 'Um dos preços marcados já foi registrado.' : error.message);
    toast.success(`${marcadas.length} ${marcadas.length === 1 ? 'preço registrado' : 'preços registrados'}.`); onSalvo(); onFechar();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !ocupado && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Pesquisar preços com IA</DialogTitle><DialogDescription>A IA procura na internet e mostra só o que está escrito na fonte. Nada é gravado antes de você conferir.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <fieldset><legend className="text-sm font-medium">Produtos (até {MAX})</legend>
            <div className="mt-2 flex max-h-32 flex-wrap gap-2 overflow-y-auto">{dados.produtos.map((p) => { const on = ids.includes(p.id); return (
              <button key={p.id} type="button" aria-pressed={on} disabled={!on && ids.length >= MAX} className="disabled:opacity-50" onClick={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])}><Badge variant={on ? 'default' : 'outline'}>{p.name}</Badge></button>); })}</div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_4rem]">
            <div><Label htmlFor="pp-tipo">Onde procurar</Label><Select value={tipo} onValueChange={setTipo}><SelectTrigger id="pp-tipo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="varejo">Supermercados</SelectItem><SelectItem value="atacado">Atacado e CEASA</SelectItem></SelectContent></Select></div>
            <div><Label htmlFor="pp-cidade">Cidade</Label><Input id="pp-cidade" list="pp-cidades" value={cidade} onChange={(e) => setCidade(e.target.value)} /><datalist id="pp-cidades">{dados.cidades.slice(0, 200).map((m) => <option key={m.codigo_ibge} value={m.nome} />)}</datalist></div>
            <div><Label htmlFor="pp-uf">UF</Label><Input id="pp-uf" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} /></div>
          </div>
          <Button variant={linhas ? 'outline' : 'default'} disabled={ocupado || !ids.length || !cidade.trim() || uf.length !== 2} onClick={pesquisar}>{ocupado && !linhas ? <Loader2 className="animate-spin" /> : <Search />}{ocupado && !linhas ? 'Pesquisando...' : linhas ? 'Pesquisar de novo' : 'Pesquisar'}</Button>
          <p className="text-xs text-muted-foreground">Usa 1 crédito da Linkfy por produto e 1 análise da DeepSeek, dentro do limite mensal da cooperativa.</p>
          {linhas && <p className="text-sm text-muted-foreground" aria-live="polite">{resumo}</p>}
          {linhas && !linhas.length && <p className="rounded-lg border p-4 text-sm">Nenhum preço comprovado foi encontrado. Tente outra cidade ou registre o preço que você viu na loja.</p>}
          {!!linhas?.length && <ul className="space-y-2">{linhas.map((l, i) => (
            <li key={i} className="flex gap-3 rounded-lg border p-3 text-sm">
              <Checkbox className="mt-1" checked={l.marcada} onCheckedChange={(v) => muda(i, { marcada: !!v })} aria-label={`Registrar ${l.produto} por ${real(l.preco)}`} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex flex-wrap items-baseline justify-between gap-2"><b>{l.produto}</b><span><b className="tabular-nums">{real(l.preco)}</b> por {l.quantidade !== 1 && `${l.quantidade.toLocaleString('pt-BR')} `}{l.unidade}</span></p>
                <p className="text-xs text-muted-foreground">{TIPOS_PRECO[l.tipo]}. {l.estabelecimento && `${l.estabelecimento}. `}{l.cidade ? `${l.cidade}/${l.uf}.` : 'A fonte não cita a cidade, por isso entra como referência e não na média do território.'}</p>
                <blockquote className="border-l-2 pl-2 text-xs">{l.trecho}</blockquote>
                <div className="flex flex-wrap items-end justify-between gap-2"><a className="inline-flex items-center gap-1 break-all underline underline-offset-2" href={l.fonte_url} target="_blank" rel="noopener noreferrer">{l.fonte}<ExternalLink className="h-3 w-3" /></a>
                  <div><Label htmlFor={`pp-d-${i}`} className="text-xs">{l.data_referencia ? 'Data da fonte' : 'A fonte não informa a data'}</Label><Input id={`pp-d-${i}`} type="date" max={hoje} className="h-9 w-40" value={l.data} onChange={(e) => muda(i, { data: e.target.value })} /></div></div>
              </div>
            </li>))}</ul>}
        </div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <DialogFooter><Button variant="outline" disabled={ocupado} onClick={onFechar}>Fechar</Button>{!!linhas?.length && <Button disabled={ocupado || !marcadas.length} onClick={salvar}>Registrar {marcadas.length || ''} {marcadas.length === 1 ? 'preço conferido' : 'preços conferidos'}</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
