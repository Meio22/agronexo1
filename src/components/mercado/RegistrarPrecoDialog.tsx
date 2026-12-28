import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { db, real, type DadosMapa } from '@/hooks/useMapaOportunidades';
import { fatorUnidade, precoPorUnidade, TIPOS_PRECO, unidadesPara, type TipoPreco } from '@/lib/mercado';
import { todaySaoPaulo } from '@/lib/contractInForce';

const FONTES = ['Visita à loja', 'Telefone ou WhatsApp', 'Encarte ou folheto', 'Nota fiscal', 'Boletim da CEASA', 'Site'];

export default function RegistrarPrecoDialog({ dados, organizationId, produtoInicial, leadInicial, onFechar, onSalvo }: {
  dados: DadosMapa; organizationId: string; produtoInicial?: string; leadInicial?: string; onFechar: () => void; onSalvo: () => void;
}) {
  const hoje = todaySaoPaulo(), lead0 = dados.players.find((p) => p.id === leadInicial), cidade0 = dados.cidades[0];
  const [f, setF] = useState({
    produto: produtoInicial ?? dados.produtos.find((p) => p.name === lead0?.produtos[0])?.id ?? '', local: lead0?.nome ?? '', tipo: 'varejo' as TipoPreco, preco: '', quantidade: '1', unidade: '',
    fonte: '', url: '', data: hoje, cidade: lead0?.cidade ?? cidade0?.nome ?? '', uf: lead0?.uf ?? cidade0?.uf ?? '',
  });
  const [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false);
  const muda = (x: Partial<typeof f>) => { setF((a) => ({ ...a, ...x })); setErro(''); };
  const produto = dados.produtos.find((p) => p.id === f.produto), unidade = f.unidade || produto?.unit || '';
  const iguais = dados.players.filter((p) => p.nome === f.local), lead = lead0 && f.local === lead0.nome ? lead0 : iguais.length === 1 ? iguais[0] : undefined;
  const unitario = produto ? precoPorUnidade(Number(f.preco), Number(f.quantidade), unidade, produto.unit) : null;
  const mudarLocal = (local: string) => { const l = dados.players.filter((p) => p.nome === local); muda({ local, ...(l.length === 1 ? { cidade: l[0].cidade ?? f.cidade, uf: l[0].uf ?? f.uf } : {}) }); };

  const salvar = async () => {
    const cidade = f.cidade.trim() || null, uf = f.uf.trim().toUpperCase() || null;
    if (!produto) return setErro('Escolha o produto.');
    if (!unitario) return setErro('Informe um preço e uma quantidade maiores que zero.');
    if (!f.fonte.trim()) return setErro('Informe a fonte do preço: de onde você tirou o valor.');
    if (!f.data || f.data > hoje) return setErro('A data da coleta não pode ser futura.');
    if (f.tipo !== 'referencia' && !f.local.trim()) return setErro('Informe o estabelecimento.');
    if (f.tipo !== 'referencia' && (!cidade || !/^[A-Z]{2}$/.test(uf ?? ''))) return setErro('Informe a cidade e a UF do estabelecimento.');
    if (uf && !/^[A-Z]{2}$/.test(uf)) return setErro('A UF tem duas letras.');
    if (f.url.trim() && !/^https?:\/\/\S+$/i.test(f.url.trim())) return setErro('O endereço da fonte começa com https://');
    setSalvando(true);
    const { error } = await db.from('mercado_precos').insert({
      organization_id: organizationId, product_id: produto.id, lead_id: lead?.id ?? null, estabelecimento: f.local.trim() || null, categoria: lead?.categoria ?? null, cidade, uf, tipo: f.tipo,
      preco: Number(f.preco), quantidade: Number(f.quantidade), unidade, fator: fatorUnidade(unidade, produto.unit), unidade_produto: produto.unit, fonte: f.fonte.trim(), fonte_url: f.url.trim() || null, data_coleta: f.data, data_referencia: f.data, origem: 'manual',
    });
    setSalvando(false);
    if (error) return setErro(error.code === '23505' ? 'Este preço já foi registrado.' : error.message);
    toast.success('Preço registrado.'); onSalvo(); onFechar();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Registrar preço</DialogTitle><DialogDescription>O valor que você viu no mercado, com a fonte e a data.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="rp-produto">Produto</Label><Select value={f.produto} onValueChange={(produto) => muda({ produto, unidade: '' })}><SelectTrigger id="rp-produto"><SelectValue placeholder="Escolha" /></SelectTrigger><SelectContent>{dados.produtos.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="rp-tipo">Tipo de preço</Label><Select value={f.tipo} onValueChange={(t) => muda({ tipo: t as TipoPreco })}><SelectTrigger id="rp-tipo"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TIPOS_PRECO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
          <div className="sm:col-span-2"><Label htmlFor="rp-local">Estabelecimento{f.tipo === 'referencia' && ' (opcional)'}</Label><Input id="rp-local" list="rp-locais" value={f.local} onChange={(e) => mudarLocal(e.target.value)} placeholder="Escolha um comprador ou digite outro nome" /><datalist id="rp-locais">{[...new Set(dados.players.map((p) => p.nome))].map((n) => <option key={n} value={n} />)}</datalist>
            {lead && <p className="mt-1 text-xs text-muted-foreground">Vai aparecer na ficha deste comprador.</p>}</div>
          <div className="grid grid-cols-[1fr_5rem_6rem] gap-2 sm:col-span-2">
            <div><Label htmlFor="rp-preco">Preço (R$)</Label><Input id="rp-preco" type="number" min={0} step="0.01" value={f.preco} onChange={(e) => muda({ preco: e.target.value })} /></div>
            <div><Label htmlFor="rp-qtd">Por</Label><Input id="rp-qtd" type="number" min={0} step="any" value={f.quantidade} onChange={(e) => muda({ quantidade: e.target.value })} /></div>
            <div><Label htmlFor="rp-un">Unidade</Label><Select value={unidade} disabled={!produto} onValueChange={(u) => muda({ unidade: u })}><SelectTrigger id="rp-un"><SelectValue /></SelectTrigger><SelectContent>{produto && unidadesPara(produto.unit).map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></div>
            {unitario && <p className="col-span-3 text-sm" aria-live="polite">Equivale a <b>{real(unitario)}</b> por {produto!.unit}. {Number(produto!.price_per_unit) > 0 && `O preço da cooperativa é ${real(Number(produto!.price_per_unit))}.`}</p>}
          </div>
          <div><Label htmlFor="rp-fonte">Fonte</Label><Input id="rp-fonte" list="rp-fontes" value={f.fonte} onChange={(e) => muda({ fonte: e.target.value })} placeholder="Ex.: Visita à loja" /><datalist id="rp-fontes">{FONTES.map((x) => <option key={x} value={x} />)}</datalist></div>
          <div><Label htmlFor="rp-data">Data da coleta</Label><Input id="rp-data" type="date" max={hoje} value={f.data} onChange={(e) => muda({ data: e.target.value })} /></div>
          <div className="grid grid-cols-[1fr_4rem] gap-2"><div><Label htmlFor="rp-cidade">Cidade</Label><Input id="rp-cidade" value={f.cidade} onChange={(e) => muda({ cidade: e.target.value })} /></div><div><Label htmlFor="rp-uf">UF</Label><Input id="rp-uf" maxLength={2} value={f.uf} onChange={(e) => muda({ uf: e.target.value.toUpperCase() })} /></div></div>
          <div><Label htmlFor="rp-url">Endereço da fonte (opcional)</Label><Input id="rp-url" type="url" value={f.url} onChange={(e) => muda({ url: e.target.value })} placeholder="https://" /></div>
        </div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <DialogFooter><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Registrar preço'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
