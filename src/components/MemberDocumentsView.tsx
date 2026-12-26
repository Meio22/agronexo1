import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileText, Download, Clock, Send, CheckCircle2 } from 'lucide-react';
import { getFileUrl, openStorageFile } from '@/utils/fileUpload';
import { useToast } from '@/hooks/use-toast';

type DocStatus = 'pendente' | 'enviado' | 'aprovado';

interface MemberDocumentsViewProps {
  memberId: string;
}

const documentTypeLabels: Record<string, string> = {
  cpf: 'CPF',
  rg: 'RG',
  comprovante_residencia: 'Comprovante de Residência',
  certidao_nascimento: 'Certidão de Nascimento',
  titulo_propriedade: 'Título de Propriedade',
  dap: 'DAP',
  car: 'CAR',
  itr: 'ITR',
  outros: 'Outros',
};

const statusConfig: Record<DocStatus, { label: string; icon: any; className: string; cardClass: string }> = {
  pendente: {
    label: 'Pendente',
    icon: Clock,
    className: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    cardClass: 'border-yellow-300',
  },
  enviado: {
    label: 'Enviado',
    icon: Send,
    className: 'bg-blue-100 text-blue-800 border-blue-300',
    cardClass: 'border-blue-300',
  },
  aprovado: {
    label: 'Aprovado',
    icon: CheckCircle2,
    className: 'bg-green-100 text-green-800 border-green-300',
    cardClass: 'border-green-300',
  },
};

const StatusBadge = ({ status }: { status: DocStatus }) => {
  const cfg = statusConfig[status] || statusConfig.pendente;
  const Icon = cfg.icon;
  return (
    <Badge variant="outline" className={`gap-1 ${cfg.className}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </Badge>
  );
};

const MemberDocumentsView = ({ memberId }: MemberDocumentsViewProps) => {
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const fetchDocs = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('member_documents')
      .select('*')
      .eq('member_id', memberId)
      .order('uploaded_at', { ascending: false });
    if (error) {
      console.error(error);
    } else {
      setDocs(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (memberId) fetchDocs();
  }, [memberId]);

  const updateStatus = async (id: string, status: DocStatus) => {
    const { error } = await supabase.from('member_documents').update({ status }).eq('id', id);
    if (error) {
      toast({ title: 'Erro ao atualizar status', description: error.message, variant: 'destructive' });
      return;
    }
    setDocs(prev => prev.map(d => (d.id === id ? { ...d, status } : d)));
    toast({ title: 'Status atualizado' });
  };

  const download = (filePath: string, name: string) => {
    openStorageFile('member-documents', filePath, name).catch((e) => console.error(e));
  };

  const groups: Record<DocStatus, any[]> = {
    pendente: docs.filter(d => (d.status || 'pendente') === 'pendente'),
    enviado: docs.filter(d => d.status === 'enviado'),
    aprovado: docs.filter(d => d.status === 'aprovado'),
  };

  const renderDoc = (doc: any) => (
    <div key={doc.id} className="flex items-center justify-between p-3 border rounded-lg gap-3 bg-background">
      <div className="flex items-center space-x-3 min-w-0 flex-1">
        <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
        <div className="min-w-0">
          <p className="font-medium truncate">{doc.document_name}</p>
          <p className="text-sm text-muted-foreground">
            {documentTypeLabels[doc.document_type] || doc.document_type}
            {doc.uploaded_at && ` · ${new Date(doc.uploaded_at).toLocaleDateString('pt-BR')}`}
            {!doc.file_path && ' · sem arquivo'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Select
          value={doc.status || 'pendente'}
          onValueChange={value => updateStatus(doc.id, value as DocStatus)}
        >
          <SelectTrigger className="w-32 h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pendente">Pendente</SelectItem>
            <SelectItem value="enviado">Enviado</SelectItem>
            <SelectItem value="aprovado">Aprovado</SelectItem>
          </SelectContent>
        </Select>
        {doc.file_path && (
          <Button variant="outline" size="sm" onClick={() => download(doc.file_path, doc.document_name)} title="Download">
            <Download className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );

  if (loading) {
    return <p className="text-sm text-muted-foreground">Carregando documentos...</p>;
  }

  if (docs.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          <FileText className="h-10 w-10 mx-auto mb-2 opacity-50" />
          Nenhum documento cadastrado para este cooperado.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        {(Object.keys(statusConfig) as DocStatus[]).map(status => {
          const cfg = statusConfig[status];
          const Icon = cfg.icon;
          return (
            <Card key={status} className={cfg.cardClass}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{cfg.label}</p>
                  <p className="text-2xl font-bold">{groups[status].length}</p>
                </div>
                <Icon className="h-8 w-8 opacity-60" />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Grouped lists */}
      {(Object.keys(statusConfig) as DocStatus[]).map(status =>
        groups[status].length > 0 ? (
          <Card key={status}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <StatusBadge status={status} />
                <span>({groups[status].length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">{groups[status].map(renderDoc)}</CardContent>
          </Card>
        ) : null,
      )}
    </div>
  );
};

export default MemberDocumentsView;
