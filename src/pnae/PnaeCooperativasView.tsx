import { invokePnae } from '@/lib/pnaeDb';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { Building2, Eye, Mail, Phone, MapPin, User, FileText } from 'lucide-react';

interface Cooperativa {
  id: string;
  nome: string;
  cnpj: string | null;
  cidade: string | null;
  estado: string | null;
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  responsavel: string | null;
  status_homologacao: string;
  created_at: string | null;
}

const PnaeCooperativasView = () => {
  const { pnaeUser } = usePnaeAuth();
  const [cooperativas, setCooperativas] = useState<Cooperativa[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Cooperativa | null>(null);

  useEffect(() => {
    const fetch = async () => {
      if (!pnaeUser?.prefeitura_id) { setLoading(false); return; }
      setLoading(true);
      const { data } = await invokePnae('pnae-prefeituras', {
        body: { action: 'list-vinculos', prefeitura_id: pnaeUser.prefeitura_id },
      });
      if (data?.cooperativas) setCooperativas(data.cooperativas);
      setLoading(false);
    };
    fetch();
  }, [pnaeUser?.prefeitura_id]);

  const formatCnpj = (cnpj: string) => {
    const c = cnpj.replace(/\D/g, '');
    if (c.length !== 14) return cnpj;
    return `${c.slice(0,2)}.${c.slice(2,5)}.${c.slice(5,8)}/${c.slice(8,12)}-${c.slice(12)}`;
  };

  const formatDate = (d: string) => {
    try { return new Date(d).toLocaleDateString('pt-BR'); } catch { return '-'; }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Cooperativas Vinculadas</h1>
        <p className="text-muted-foreground">Cooperativas/associações vinculadas à sua prefeitura</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {cooperativas.length} cooperativa(s) vinculada(s)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : cooperativas.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              Nenhuma cooperativa vinculada à sua prefeitura ainda.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Cidade/UF</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cooperativas.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        {c.nome}
                      </div>
                    </TableCell>
                    <TableCell>{[c.cidade, c.estado].filter(Boolean).join('/') || '-'}</TableCell>
                    <TableCell>
                      <Badge variant="default">{c.status_homologacao}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => setSelected(c)}>
                        <Eye className="h-4 w-4 mr-1" />
                        Visualizar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Details Modal */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              {selected?.nome}
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <InfoItem icon={FileText} label="CNPJ" value={selected.cnpj ? formatCnpj(selected.cnpj) : '-'} />
                <InfoItem icon={User} label="Responsável" value={selected.responsavel || '-'} />
                <InfoItem icon={Mail} label="Email" value={selected.email || '-'} />
                <InfoItem icon={Phone} label="Telefone" value={selected.telefone || '-'} />
              </div>
              <InfoItem icon={MapPin} label="Endereço" value={selected.endereco || '-'} />
              <div className="grid grid-cols-2 gap-4">
                <InfoItem icon={MapPin} label="Cidade/UF" value={[selected.cidade, selected.estado].filter(Boolean).join('/') || '-'} />
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Status</p>
                  <Badge variant={selected.status_homologacao === 'homologada' ? 'default' : 'secondary'}>
                    {selected.status_homologacao}
                  </Badge>
                </div>
              </div>
              {selected.created_at && (
                <p className="text-xs text-muted-foreground">Cadastrada em: {formatDate(selected.created_at)}</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const InfoItem = ({ icon: Icon, label, value }: { icon: any; label: string; value: string }) => (
  <div>
    <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
      <Icon className="h-3 w-3" />
      {label}
    </p>
    <p className="text-sm font-medium text-foreground">{value}</p>
  </div>
);

export default PnaeCooperativasView;
