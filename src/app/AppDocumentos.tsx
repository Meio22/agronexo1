import { useCallback, useEffect, useRef, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, Download, Upload, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

const DOC_TYPES: Record<string, string> = {
  cpf: 'CPF',
  rg: 'RG',
  comprovante_residencia: 'Comprovante de Residência',
  certidao_nascimento: 'Certidão de Nascimento',
  titulo_propriedade: 'Título de Propriedade',
  dap: 'DAP / CAF',
  car: 'CAR',
  itr: 'ITR',
  outros: 'Outros',
};

const STATUS_LABEL: Record<string, string> = {
  pendente: 'Pendente',
  enviado: 'Enviado',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
};

export default function AppDocumentos() {
  const { call } = useMemberAppApi();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [docType, setDocType] = useState('');
  const [docName, setDocName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await call('documents');
      setItems(d.documents || []);
    } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  }, [call]);

  useEffect(() => { load(); }, [load]);

  const upload = async () => {
    if (!docType) { toast.error('Selecione o tipo de documento'); return; }
    if (!file) { toast.error('Selecione o arquivo'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('Arquivo maior que 10 MB'); return; }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await call('documents', {
        method: 'POST',
        body: {
          document_type: docType,
          document_name: docName || file.name,
          file_name: file.name,
          file_base64: base64,
        },
      });
      toast.success('Documento enviado para a cooperativa');
      setOpen(false);
      setDocType(''); setDocName(''); setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      load();
    } catch (e: any) { toast.error(e.message); }
    setUploading(false);
  };

  const remove = async (d: any) => {
    if (!confirm('Excluir este documento?')) return;
    try {
      await call('documents', { method: 'DELETE', query: { id: d.id } });
      toast.success('Documento excluído');
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <MemberAppLayout title="Meus Documentos">
      <Button className="w-full h-12 mb-4" onClick={() => setOpen(true)}>
        <Upload className="h-4 w-4 mr-2" /> Enviar documento
      </Button>

      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!loading && items.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-8">Nenhum documento cadastrado.</p>
      )}
      <div className="space-y-3 pb-4">
        {items.map((d) => (
          <Card key={d.id}>
            <CardContent className="p-3 flex items-center gap-3">
              <FileText className="h-5 w-5 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate">{d.document_name || DOC_TYPES[d.document_type] || d.document_type}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {DOC_TYPES[d.document_type] || d.document_type}
                  {d.uploaded_at && ' · ' + format(new Date(d.uploaded_at), 'dd/MM/yyyy', { locale: ptBR })}
                </div>
                {d.status && (
                  <Badge variant="secondary" className="mt-1 text-[10px]">
                    {STATUS_LABEL[d.status] || d.status}
                  </Badge>
                )}
              </div>
              {d.signed_url && (
                <a href={d.signed_url} target="_blank" rel="noreferrer">
                  <Button size="icon" variant="ghost"><Download className="h-4 w-4" /></Button>
                </a>
              )}
              {d.uploaded_by_member && d.status === 'pendente' && (
                <Button size="icon" variant="ghost" onClick={() => remove(d)} aria-label="Excluir">
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Enviar documento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Tipo</Label>
              <Select value={docType} onValueChange={setDocType}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DOC_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Nome (opcional)</Label>
              <Input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Ex: RG frente e verso" />
            </div>
            <div>
              <Label>Arquivo (PDF ou imagem, até 10 MB)</Label>
              <Input
                ref={inputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <Button className="w-full h-12" onClick={upload} disabled={uploading}>
              {uploading ? 'Enviando...' : 'Enviar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MemberAppLayout>
  );
}
