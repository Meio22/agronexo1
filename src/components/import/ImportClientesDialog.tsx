import { supabase } from '@/integrations/supabase/client';
import { ImportDialog, type SaveResult } from './ImportDialog';
import { CLIENTE_COLUMNS, conferirClientes, type Cliente, type ClienteImport } from '@/lib/clienteImport';
import type { PedidoCliente } from '@/lib/clientes';
import { explicarErroCliente } from '@/lib/documento';
import { downloadSheet, readSheet, type ReviewRow } from '@/lib/spreadsheet';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  clientes: Cliente[];
  pedidos: PedidoCliente[];
  onSaved: () => void;
}

export function ImportClientesDialog({ open, onOpenChange, organizationId, clientes, pedidos, onSaved }: Props) {
  const save = async (rows: ReviewRow<ClienteImport>[], onProgress: (n: number) => void): Promise<SaveResult> => {
    const result: SaveResult = { saved: 0, failures: [] };
    for (const [i, r] of rows.entries()) {
      const { id, dados } = r.data!;
      const { error } = id
        ? await supabase.from('nfe_destinatarios').update(dados).eq('id', id).select('id').single()
        : await supabase.from('nfe_destinatarios').insert({ ...dados, nome: dados.nome!, documento_tipo: dados.documento_tipo ?? 'cpf', organization_id: organizationId }).select('id').single();
      if (error) result.failures.push({ line: r.line, title: r.title, message: explicarErroCliente(error) });
      else result.saved++;
      onProgress(i + 1);
    }
    onSaved();
    return result;
  };

  return (
    <ImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Importar clientes"
      description="Só o nome é obrigatório. O sistema reconhece quem já está cadastrado pelo CPF ou CNPJ, ou pelo nome. Células vazias não apagam nada. Você confere tudo antes de gravar."
      onTemplate={() => downloadSheet('modelo-clientes.xlsx', [CLIENTE_COLUMNS.map((c) => c.label)])}
      read={(bytes, name) => {
        const sheet = readSheet(bytes, name, [...CLIENTE_COLUMNS]);
        return { sheet, rows: conferirClientes(sheet, clientes, pedidos) };
      }}
      save={save}
    />
  );
}
