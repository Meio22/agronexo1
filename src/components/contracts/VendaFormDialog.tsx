import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useCadastrarProduto, useCadastrosVenda, useSalvarVenda } from '@/hooks/useVendas';
import { explicarErroCliente, formatarDocumento } from '@/lib/documento';
import { CANAIS, ETAPAS, FORMAS, comDivisao, erroDaVenda, firmada, formDaVenda, itemVazio, mesesDoPeriodo, nomeMes, numero, redividir, somaMeses, texto, totalItens, vendaVazia, type FormVenda, type ItemBanco, type ItemForm, type Venda } from '@/lib/vendas';
import { conferirItem, nomeProduto } from '@/lib/leitura';
import type { VendaLida } from './LerDocumentoDialog';
import { formatProductLabel, normalizeUnit, productKey } from '@/utils/productKey';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  /** Venda em edição, com os itens já carregados. Sem ela, é uma venda nova. */
  venda?: { venda: Venda; itens: ItemBanco[] } | null;
  inicial?: VendaLida | null;
  onSaved: (id: string) => void;
}

const brl = (n: number) => (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const selectCls = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
const NOVO = '__novo';

export function VendaFormDialog({ open, onOpenChange, organizationId, venda, inicial, onSaved }: Props) {
  const [form, setForm] = useState<FormVenda>(vendaVazia);
  const [erro, setErro] = useState('');
  const { data: cad, isError: cadErro } = useCadastrosVenda(organizationId, open);
  const salvar = useSalvarVenda(organizationId);
  const cadastrar = useCadastrarProduto(organizationId);
  const antiga = !!venda;
  const lido = antiga ? undefined : inicial?.conferencia;

  useEffect(() => {
    if (!open) return;
    setForm(venda ? formDaVenda(venda.venda, venda.itens) : inicial?.form ?? vendaVazia());
    setErro('');
    // Só ao abrir: atualizações por trás não podem apagar o que está sendo digitado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const mudar = (p: Partial<FormVenda>) => { setErro(''); setForm((f) => comDivisao({ ...f, ...p })); };
  const mudarItem = (chave: string, p: Partial<ItemForm>) => { setErro(''); setForm((f) => comDivisao({ ...f, itens: f.itens.map((i) => (i.chave === chave ? { ...i, ...p } : i)) })); };
  const meses = mesesDoPeriodo(form.start_date, form.end_date);
  const cotacao = form.forma === 'Cotação';
  const soma = totalItens(form.itens);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const problema = erroDaVenda(form, antiga);
    if (problema) { setErro(problema); return; }
    salvar.mutate({ id: venda?.venda.id ?? null, form, nomeCliente: cad?.clientes.find((c) => c.id === form.cliente_id)?.nome ?? '' }, {
      onSuccess: onSaved,
      onError: (err) => setErro(`Não foi possível salvar. ${explicarErroCliente(err as Error)}`),
    });
  };

  const campo = (key: 'name' | 'numero' | 'assinado_em' | 'chamada' | 'prazo_resposta' | 'start_date' | 'end_date' | 'valor', label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2">
      <Label htmlFor={`venda-${key}`}>{label}</Label>
      <Input id={`venda-${key}`} value={form[key]} onChange={(e) => mudar({ [key]: e.target.value })} {...props} />
    </div>
  );
  const grade = 'grid grid-cols-1 gap-3 md:grid-cols-3';

  return (
    <Dialog open={open} onOpenChange={(o) => !salvar.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{antiga ? 'Editar venda' : 'Nova venda'}</DialogTitle>
          <DialogDescription>{cotacao ? 'Cotação mostra o que temos e o preço, sem reservar produção.' : 'O que o cliente pede, quanto e em que meses.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} noValidate className="space-y-6">
          {inicial?.aviso && !antiga && <p className="rounded-md bg-muted p-3 text-sm">{inicial.aviso}</p>}
          {lido && (
            <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
              <p><b>Lido pela IA{lido.escaneado ? ' a partir de um PDF escaneado' : ''}.</b> Confira cada campo com o documento antes de salvar.</p>
              {lido.contratada && <p>Fornecedor no documento: {lido.contratada}</p>}
              {lido.cronograma && <p>Cronograma no documento: {lido.cronograma}</p>}
              {lido.observacoes && <p>A IA observou: {lido.observacoes}</p>}
            </div>
          )}
          {!antiga && inicial?.arquivo && <p className="text-sm text-muted-foreground">Arquivo que será anexado: {inicial.arquivo.name}</p>}
          <fieldset className={grade}>
            <legend className="mb-2 font-semibold">Dados da venda</legend>
            {!antiga && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="venda-forma">Tipo de documento</Label>
                  <select id="venda-forma" className={selectCls} value={form.forma} onChange={(e) => mudar({ forma: e.target.value, etapa: e.target.value === 'Cotação' ? 'demanda' : form.etapa })}>
                    {FORMAS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="venda-etapa">Em que ponto está</Label>
                  <select id="venda-etapa" className={selectCls} value={form.etapa} disabled={cotacao} onChange={(e) => mudar({ etapa: e.target.value as FormVenda['etapa'] })}>
                    {ETAPAS.slice(0, 3).map((x) => <option key={x.id} value={x.id}>{x.id === 'contrato' ? 'Documento já assinado' : `${x.nome}: ${x.ajuda.toLowerCase()}`}</option>)}
                  </select>
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="venda-canal">Canal</Label>
              <select id="venda-canal" className={selectCls} value={form.canal} onChange={(e) => mudar({ canal: e.target.value, ferias: e.target.value === 'PNAE' })}>
                <option value="">Não informado</option>
                {CANAIS.map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="venda-cliente">Cliente{antiga ? '' : ' *'}</Label>
              <select id="venda-cliente" className={selectCls} value={form.clienteNovo ? NOVO : form.cliente_id} disabled={!cad}
                onChange={(e) => mudar(e.target.value === NOVO ? { cliente_id: '', clienteNovo: { nome: '', documento: '', municipio: '', uf: '' } } : { cliente_id: e.target.value, clienteNovo: null })}>
                <option value="">{cad ? 'Escolha o cliente' : 'Carregando...'}</option>
                <option value={NOVO}>+ Cadastrar cliente novo</option>
                {(cad?.clientes ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}{c.documento ? ` · ${formatarDocumento(c.documento)}` : ''}</option>)}
              </select>
            </div>
            {form.clienteNovo && (
              <>
                {([['nome', 'Nome do cliente novo *'], ['documento', 'CPF ou CNPJ do cliente'], ['municipio', 'Município'], ['uf', 'UF']] as const).map(([k, l]) => (
                  <div key={k} className="space-y-2">
                    <Label htmlFor={`cliente-${k}`}>{l}</Label>
                    <Input id={`cliente-${k}`} maxLength={k === 'uf' ? 2 : undefined} value={form.clienteNovo![k]} onChange={(e) => mudar({ clienteNovo: { ...form.clienteNovo!, [k]: k === 'uf' ? e.target.value.toUpperCase() : e.target.value } })} />
                  </div>
                ))}
              </>
            )}
            {campo('name', 'Nome da venda', { placeholder: 'Se vazio, usa o número e o cliente' })}
            {campo('numero', cotacao ? 'Número da cotação' : form.forma === 'Contrato' ? 'Número do contrato' : 'Número da ordem de serviço')}
            {firmada(form) && campo('assinado_em', 'Data de assinatura', { type: 'date' })}
            {campo('chamada', 'Chamada pública ou edital')}
            {!firmada(form) && campo('prazo_resposta', 'Responder até', { type: 'date' })}
          </fieldset>

          <fieldset className={grade}>
            <legend className="mb-2 font-semibold">Período das entregas</legend>
            {campo('start_date', 'Início', { type: 'date' })}
            {campo('end_date', 'Fim', { type: 'date' })}
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={form.ferias} onChange={(e) => mudar({ ferias: e.target.checked })} />
              Dividir sem janeiro e julho (férias escolares)
            </label>
          </fieldset>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">Itens</h3>
              <Button type="button" variant="outline" size="sm" onClick={() => mudar({ itens: [...form.itens, itemVazio()] })}><Plus className="mr-1 h-4 w-4" />Adicionar item</Button>
            </div>
            {cadErro && <p role="alert" className="text-sm text-destructive">Não foi possível carregar clientes e produtos. Feche e abra de novo.</p>}
            {cad && !cad.produtos.length && <p className="text-sm text-muted-foreground">Nenhum produto cadastrado. <Link className="underline" to="/production">Cadastre os produtos</Link> antes de montar a venda.</p>}
            {form.itens.map((i, n) => {
              const produtos = cad?.produtos ?? [];
              const atual = productKey(i.product_type, i.unit);
              const doCadastro = produtos.find((p) => productKey(p.name, p.unit) === atual);
              const q = numero(i.quantidade), dist = somaMeses(i, meses), falta = q - dist;
              const temMeses = Object.values(i.meses).some(Boolean);
              const doc = lido?.itens[i.chave], conta = doc && conferirItem(q, numero(i.preco), doc);
              return (
                <div key={i.chave} className="space-y-3 rounded-lg border p-3" role="group" aria-label={`Item ${n + 1}`}>
                  <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                    <div className="col-span-2 space-y-2 md:col-span-1">
                      <Label htmlFor={`p-${i.chave}`}>Produto</Label>
                      <select id={`p-${i.chave}`} className={selectCls} value={i.product_type ? atual : ''}
                        onChange={(e) => { const p = produtos.find((x) => productKey(x.name, x.unit) === e.target.value); if (p) mudarItem(i.chave, { product_type: p.name, unit: p.unit }); }}>
                        <option value="">Escolha o produto</option>
                        {i.product_type && !doCadastro && <option value={atual}>{formatProductLabel(i.product_type, i.unit)} · fora do cadastro</option>}
                        {produtos.map((p) => <option key={p.id} value={productKey(p.name, p.unit)}>{formatProductLabel(p.name, p.unit)}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`q-${i.chave}`}>Quantidade total</Label>
                      <Input id={`q-${i.chave}`} inputMode="decimal" value={i.quantidade} onChange={(e) => mudarItem(i.chave, { quantidade: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`v-${i.chave}`}>Preço (R$ por {i.unit})</Label>
                      <Input id={`v-${i.chave}`} inputMode="decimal" value={i.preco} onChange={(e) => mudarItem(i.chave, { preco: e.target.value })} />
                    </div>
                    <p className="pb-2 text-sm"><span className="block text-muted-foreground">Total</span><b className="tabular">{brl(q * numero(i.preco))}</b></p>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remover item ${n + 1}`} disabled={i.usado > 0} title={i.usado > 0 ? 'Item com entrega não pode ser removido' : 'Remover'} onClick={() => mudar({ itens: form.itens.filter((x) => x !== i) })}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  {doc && conta && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                      <span className="text-muted-foreground">No documento: {doc.produto}, {texto(doc.quantidade)} {doc.unidade}{doc.preco > 0 && ` a ${brl(doc.preco)}`}{doc.total > 0 && `, total ${brl(doc.total)}`}</span>
                      {!conta.confere && <span className="text-destructive">Quantidade × preço não bate com o total da linha.</span>}
                      {conta.usar !== null && <Button type="button" variant="outline" size="sm" onClick={() => mudarItem(i.chave, { quantidade: texto(conta.usar!) })}>Usar {texto(conta.usar)} {i.unit}</Button>}
                      {i.product_type && doc.unidade && normalizeUnit(doc.unidade) !== normalizeUnit(i.unit) && <span className="text-destructive">Unidade diferente do cadastro ({i.unit}). Converta quantidade e preço.</span>}
                      {!i.product_type && <Button type="button" variant="outline" size="sm" disabled={cadastrar.isPending} onClick={() => cadastrar.mutate({ name: nomeProduto(doc.produto), unit: i.unit, price: numero(i.preco) || 0 }, {
                        onSuccess: (p) => mudarItem(i.chave, { product_type: p.name, unit: p.unit }), onError: () => setErro('Não foi possível cadastrar o produto. Tente de novo.'),
                      })}>Cadastrar "{nomeProduto(doc.produto)}" ({i.unit})</Button>}
                    </div>
                  )}
                  {meses.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span>Por mês</span>
                        <Button type="button" variant="outline" size="sm" disabled={!(q > 0)} onClick={() => mudar({ itens: form.itens.map((x) => (x === i ? redividir(x, form) : x)) })}>Dividir por igual</Button>
                        {!temMeses ? <span className="text-muted-foreground">sem quantidade por mês</span>
                          : Math.abs(falta) <= 0.005 ? <span className="text-green-700">soma {texto(dist)} {i.unit}, confere com o total</span>
                          : <span className="text-destructive">{falta > 0 ? `faltam ${texto(falta)}` : `passou ${texto(-falta)}`} {i.unit}</span>}
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12">
                        {meses.map((m) => (
                          <div key={m}>
                            <Label htmlFor={`${i.chave}-${m}`} className="text-xs text-muted-foreground">{nomeMes(m)}</Label>
                            <Input id={`${i.chave}-${m}`} className="h-9 px-2 text-right tabular" inputMode="decimal" value={i.meses[m] ?? ''} onChange={(e) => mudarItem(i.chave, { auto: false, meses: { ...i.meses, [m]: e.target.value } })} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!meses.length && <p className="text-sm text-muted-foreground">Informe o início e o fim das entregas para distribuir as quantidades por mês.</p>}
          </section>

          <div className={grade}>
            <p className="text-sm"><span className="block text-muted-foreground">Soma dos itens</span><b className="text-lg tabular">{brl(soma)}</b></p>
            <div>
              {campo('valor', 'Valor no documento (R$)', { inputMode: 'decimal', placeholder: 'Se vazio, usa a soma dos itens' })}
              {form.valor.trim() && form.itens.length > 0 && Math.abs(numero(form.valor) - soma) > 0.005 && <p className="mt-1 text-xs text-yellow-800">Diferente da soma dos itens em {brl(Math.abs(numero(form.valor) - soma))}.</p>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="venda-desc">Observações</Label>
            <Textarea id="venda-desc" value={form.description} onChange={(e) => mudar({ description: e.target.value })} />
          </div>

          <div className="sticky -bottom-6 -mx-6 -mb-6 space-y-3 border-t bg-background px-6 py-4">
            {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" disabled={salvar.isPending} onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvar.isPending || !cad}>{salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{antiga ? 'Salvar' : cotacao ? 'Salvar cotação' : 'Salvar venda'}</Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
