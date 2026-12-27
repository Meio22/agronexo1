import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { TIPOS_CLIENTE, dadosParaGravar, erroDoForm, formDoCliente, formVazio, procurarRepetidos, type CampoCliente, type Cliente, type FormCliente } from '@/lib/clienteImport';
import type { PedidoCliente } from '@/lib/clientes';
import { explicarErroCliente, formatarDocumento, tipoDocumento } from '@/lib/documento';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  /** Cadastro em edição; sem ele, é um cliente novo. */
  cliente: Cliente | null;
  /** Nome e telefone de quem já comprou, para completar o cadastro. */
  inicial?: Partial<FormCliente>;
  clientes: Cliente[];
  pedidos: PedidoCliente[];
  onSaved: (nome: string) => void;
}

export function ClienteFormDialog({ open, onOpenChange, organizationId, cliente, inicial, clientes, pedidos, onSaved }: Props) {
  const [form, setForm] = useState<FormCliente>(formVazio);
  const [erro, setErro] = useState('');
  const [avisos, setAvisos] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setForm(cliente ? formDoCliente(cliente) : { ...formVazio(), ...inicial });
    setErro('');
    setAvisos([]);
    // Só ao abrir: atualizar a lista por trás não pode apagar o que está sendo digitado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const salvar = useMutation({
    mutationFn: async () => {
      const dados = dadosParaGravar(form, cliente);
      const { error } = cliente
        ? await supabase.from('nfe_destinatarios').update(dados).eq('id', cliente.id).select('id').single()
        : await supabase.from('nfe_destinatarios').insert({ ...dados, organization_id: organizationId }).select('id').single();
      if (error) throw error;
      return dados.nome;
    },
    onSuccess: onSaved,
    onError: (e: Error) => setErro(`Não foi possível salvar. ${explicarErroCliente(e)}`),
  });

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const problema = erroDoForm(form);
    const { bloqueio, avisos: novos } = problema ? { bloqueio: problema, avisos: [] } : procurarRepetidos(form, cliente?.id ?? null, clientes, pedidos);
    setErro(bloqueio ?? '');
    // Aviso de repetido aparece uma vez; o segundo clique confirma
    const confirmado = novos.every((a) => avisos.includes(a));
    setAvisos(novos);
    if (!bloqueio && confirmado) salvar.mutate();
  };

  const mudar = (key: CampoCliente, valor: string) => {
    setForm((f) => ({ ...f, [key]: valor }));
    setErro('');
    if (key === 'nome' || key === 'documento' || key === 'telefone') setAvisos([]);
  };

  const campo = (key: CampoCliente, label: string, props: React.ComponentProps<typeof Input> = {}, className = '') => (
    <div className={`space-y-2 ${className}`}>
      <Label htmlFor={`cli-${key}`}>{label}</Label>
      <Input id={`cli-${key}`} value={form[key]} onChange={(e) => mudar(key, e.target.value)} {...props} />
    </div>
  );
  const secao = 'grid grid-cols-1 gap-3 md:grid-cols-2';

  return (
    <Dialog open={open} onOpenChange={(o) => !salvar.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{cliente ? 'Editar cliente' : 'Novo cliente'}</DialogTitle>
          <DialogDescription>Este cadastro também é usado na busca de destinatários da NF-e.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} noValidate className="space-y-5">
          <fieldset className={secao}>
            <legend className="mb-2 font-semibold">Identificação</legend>
            {campo('nome', 'Nome ou razão social *', {}, 'md:col-span-2')}
            {campo('documento', 'CPF ou CNPJ', { placeholder: '00.000.000/0000-00', onBlur: () => { if (tipoDocumento(form.documento)) setForm((f) => ({ ...f, documento: formatarDocumento(f.documento) })); } })}
            {campo('ie', 'Inscrição estadual')}
            <div className="space-y-2">
              <Label htmlFor="cli-tipo">Tipo</Label>
              <select id="cli-tipo" value={form.tipo} onChange={(e) => mudar('tipo', e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Não informado</option>
                {TIPOS_CLIENTE.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            {campo('responsavel', 'Responsável', { placeholder: 'Quem compra ou recebe' })}
          </fieldset>
          <fieldset className={secao}>
            <legend className="mb-2 font-semibold">Contato e endereço</legend>
            {campo('telefone', 'Telefone ou WhatsApp', { inputMode: 'tel', placeholder: '(00) 00000-0000' })}
            {campo('email', 'E-mail', { type: 'email' })}
            {campo('cep', 'CEP', { inputMode: 'numeric' })}
            {campo('logradouro', 'Endereço')}
            {campo('numero', 'Número')}
            {campo('complemento', 'Complemento')}
            {campo('bairro', 'Bairro')}
            {campo('municipio', 'Município')}
            {campo('uf', 'UF', { maxLength: 2 })}
          </fieldset>
          <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <legend className="mb-2 font-semibold">Dados bancários</legend>
            {campo('banco', 'Banco')}
            {campo('agencia', 'Agência')}
            {campo('conta', 'Conta')}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="cli-obs">Observações</Label>
            <Textarea id="cli-obs" value={form.observacoes} onChange={(e) => mudar('observacoes', e.target.value)} />
          </div>
          {/* Fixo no rodapé: a mensagem não pode empurrar o botão para fora da tela */}
          <div className="sticky -bottom-6 -mx-6 -mb-6 space-y-3 border-t bg-background px-6 py-4">
            {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
            {!erro && avisos.length > 0 && (
              <div role="alert" className="space-y-1 rounded-md bg-yellow-100 p-3 text-sm text-yellow-800">
                <p className="font-semibold">Pode ser um cliente repetido:</p>
                {avisos.map((a) => <p key={a}>{a}</p>)}
              </div>
            )}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" disabled={salvar.isPending} onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvar.isPending}>
                {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {avisos.length > 0 && !erro ? 'Salvar mesmo assim' : 'Salvar'}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
