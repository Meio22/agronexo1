import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { documentos, useGravarDocumento, type CamposDocumento } from '@/hooks/useDocumentos';
import { TIPOS_DOCUMENTO, nomeTipo, type Documento, type TipoDocumento } from '@/lib/documentos';

export interface PedidoDocumento { modo: 'novo' | 'corrigir' | 'renovar'; doc?: Documento; tipo?: TipoDocumento; nome?: string; aoSalvar?: (id: string) => Promise<unknown> }
const MAX_MB = 20;

export function DocumentoDialog({ pedido, org, usuario, onClose }: { pedido: PedidoDocumento; org: string; usuario: string | null; onClose: () => void }) {
  const { modo, doc } = pedido, renovar = modo === 'renovar';
  const { toast } = useToast();
  const gravar = useGravarDocumento();
  const [f, setF] = useState<CamposDocumento>(() => ({
    document_type: doc?.document_type ?? pedido.tipo ?? 'certidao_federal', custom_type_label: doc?.custom_type_label ?? pedido.nome ?? '', name: doc?.name ?? pedido.nome ?? '',
    document_number: renovar ? '' : doc?.document_number ?? '', issuer: doc?.issuer ?? '', issue_date: renovar ? '' : doc?.issue_date ?? '', expiry_date: renovar ? '' : doc?.expiry_date ?? '', notes: renovar ? '' : doc?.notes ?? '',
  }));
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const campo = (k: keyof CamposDocumento, rotulo: string, extra: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2"><Label htmlFor={`doc-${k}`}>{rotulo}</Label><Input id={`doc-${k}`} value={f[k]} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); }} {...extra} /></div>
  );
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const nome = f.name.trim() || nomeTipo(f.document_type, f.custom_type_label);
    if (f.document_type === 'outro' && !f.custom_type_label.trim()) return setErro('Informe qual é o tipo do documento.');
    if (f.issue_date && f.expiry_date && f.expiry_date < f.issue_date) return setErro('A validade vem antes da data de emissão.');
    if (renovar && !arquivo) return setErro('Anexe o arquivo da nova versão.');
    if (renovar && doc?.expiry_date && !f.expiry_date) return setErro('Informe a validade da nova versão.');
    if (arquivo && arquivo.size > MAX_MB * 1024 * 1024) return setErro(`O arquivo passa de ${MAX_MB} MB.`);
    setErro('');
    const dados = { ...f, name: nome };
    try {
      await gravar.mutateAsync(async () => {
        const id = renovar ? await documentos.renovar(doc!, dados, arquivo!) : modo === 'corrigir' ? await documentos.corrigir(doc!, dados, arquivo) : await documentos.criar(org, usuario, dados, arquivo);
        await pedido.aoSalvar?.(id);
      });
      toast({ title: renovar ? 'Nova versão salva' : modo === 'corrigir' ? 'Documento corrigido' : 'Documento cadastrado' });
      onClose();
    } catch (x) { setErro((x as Error).message); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{renovar ? `Renovar: ${doc!.name}` : modo === 'corrigir' ? 'Corrigir documento' : 'Enviar documento'}</DialogTitle>
          <DialogDescription>{renovar ? 'A nova versão passa a valer. A atual fica guardada no histórico.' : modo === 'corrigir' ? 'Use para acertar dados digitados. Para um documento novo no lugar deste, use Renovar.' : 'O documento entra na lista e passa a ser acompanhado pela validade.'}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={salvar} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!renovar && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="doc-tipo">Tipo</Label>
                  <Select value={f.document_type} onValueChange={(v) => setF((x) => ({ ...x, document_type: v as TipoDocumento }))}>
                    <SelectTrigger id="doc-tipo"><SelectValue /></SelectTrigger>
                    <SelectContent>{TIPOS_DOCUMENTO.map((g) => <SelectGroup key={g.grupo}><SelectLabel>{g.grupo}</SelectLabel>{g.tipos.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectGroup>)}</SelectContent>
                  </Select>
                </div>
                {f.document_type === 'outro' && campo('custom_type_label', 'Qual tipo')}
                {campo('name', 'Nome do documento', { placeholder: nomeTipo(f.document_type) })}
              </>
            )}
            {campo('document_number', 'Número (opcional)')}
            {campo('issuer', 'Órgão emissor (opcional)', { placeholder: 'Ex.: Receita Federal' })}
            {campo('issue_date', 'Data de emissão', { type: 'date' })}
            {campo('expiry_date', 'Validade (deixe vazio se não vence)', { type: 'date' })}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="doc-arquivo">Arquivo (PDF ou imagem)</Label>
              <Input id="doc-arquivo" type="file" accept=".pdf,image/*" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
              {modo === 'corrigir' && doc?.file_name && !arquivo && <p className="text-xs text-muted-foreground">Atual: {doc.file_name}. Um arquivo novo substitui este, sem guardar no histórico.</p>}
            </div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="doc-obs">Observações (opcional)</Label><Textarea id="doc-obs" rows={2} value={f.notes} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, notes: v })); }} /></div>
          </div>
          {erro && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro}</p>}
          <DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={gravar.isPending}>{gravar.isPending ? 'Salvando...' : renovar ? 'Salvar nova versão' : 'Salvar'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
