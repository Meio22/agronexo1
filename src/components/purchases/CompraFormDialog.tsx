import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { compras, useGravarCompra } from '@/hooks/useCompras';
import { compraParaGravar, erroDaCompra, formDaCompra, type Compra, type FormCompra } from '@/lib/compras';
import { todaySaoPaulo } from '@/lib/contractInForce';

const UNIDADES = ['Kg', 'Ton', 'Sacos', 'm³', 'Litros', 'Unidades', 'Milheiro', 'Horas'];

interface Props { compra: Compra | null; temAdesao: boolean; org: string; usuario: string | null; onClose: () => void; onCreated: (id: string) => void }

export function CompraFormDialog({ compra, temAdesao, org, usuario, onClose, onCreated }: Props) {
  const { toast } = useToast();
  const gravar = useGravarCompra();
  const hoje = todaySaoPaulo();
  const [f, setF] = useState<FormCompra>(() => formDaCompra(compra, hoje));
  const [erro, setErro] = useState('');

  const campo = (k: keyof FormCompra, rotulo: string, extra: React.ComponentProps<typeof Input> = {}, ajuda?: string) => (
    <div className="space-y-2">
      <Label htmlFor={`compra-${k}`}>{rotulo}</Label>
      <Input id={`compra-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
      {ajuda && <p className="text-xs text-muted-foreground">{ajuda}</p>}
    </div>
  );
  const salvar = async (status: 'rascunho' | 'aberta') => {
    const e = erroDaCompra(f);
    setErro(e ?? '');
    if (e) return;
    try {
      if (compra) await gravar.mutateAsync(() => compras.editar(compra.id, compraParaGravar(f, hoje)));
      else onCreated((await gravar.mutateAsync(() => compras.criar(org, usuario, compraParaGravar(f, hoje), status))) as string);
      toast({ title: compra ? 'Compra atualizada' : status === 'aberta' ? 'Compra aberta para adesão' : 'Rascunho salvo' });
      onClose();
    } catch (x) { setErro((x as Error).message); }
  };
  const num = { inputMode: 'decimal' as const, placeholder: 'sem limite' };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{compra ? 'Editar compra coletiva' : 'Nova compra coletiva'}</DialogTitle>
          <DialogDescription>Os cooperados aderem com a quantidade que precisam, pelo app ou com a equipe.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void salvar('aberta'); }} className="space-y-4">
          {campo('name', 'Insumo ou produto', { placeholder: 'Ex.: Adubo orgânico' })}
          <div className="space-y-2">
            <Label htmlFor="compra-desc">Especificação</Label>
            <Textarea id="compra-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Tipo, embalagem, local de entrega" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="compra-un">Unidade</Label>
              <Select value={f.unit} disabled={temAdesao} onValueChange={(unit) => setF({ ...f, unit })}>
                <SelectTrigger id="compra-un"><SelectValue /></SelectTrigger>
                <SelectContent>{[...new Set([...UNIDADES, f.unit])].map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
              </Select>
              {temAdesao && <p className="text-xs text-muted-foreground">Não muda depois que alguém aderiu.</p>}
            </div>
            {campo('estimated_price', 'Preço no varejo, por unidade (R$)', { inputMode: 'decimal' }, 'Usado para calcular a economia. O cooperado vê como preço de referência.')}
            {campo('min_total_quantity', 'Meta de volume (opcional)', { inputMode: 'decimal' })}
            {campo('min_quantity', 'Mínimo por cooperado (opcional)', num)}
            {campo('max_quantity', 'Máximo por cooperado (opcional)', num)}
            {campo('starts_at', 'Início', { type: 'date' })}
            {campo('ends_at', 'Prazo para aderir', { type: 'date' })}
            {campo('photo_url', 'Link da foto (opcional)', { placeholder: 'https://...' })}
          </div>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            {!compra && <Button type="button" variant="outline" disabled={gravar.isPending} onClick={() => void salvar('rascunho')}>Salvar rascunho</Button>}
            <Button type="submit" disabled={gravar.isPending}>{gravar.isPending ? 'Salvando...' : compra ? 'Salvar' : 'Abrir para adesão'}</Button>
          </DialogFooter>
          {!compra && <p className="text-xs text-muted-foreground">Ao abrir, todos os cooperados ativos recebem um aviso no app.</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
