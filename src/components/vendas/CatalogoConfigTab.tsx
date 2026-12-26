import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Store, Copy, CheckCircle2, ExternalLink, Upload, Trash2, Plus, Truck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';

interface FreteRow {
  id: string;
  cidade: string;
  estado: string;
  valor_frete: number;
  quantidade_frete_gratis: number | null;
  dias_entrega: number;
  ativo: boolean;
}

const CatalogoConfigTab = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [orgSlug, setOrgSlug] = useState<string | null>(null);
  const [config, setConfig] = useState({
    ativo: false,
    modo_compra: 'whatsapp',
    titulo_personalizado: '',
    descricao: '',
    cor_primaria: '#16a34a',
    whatsapp_numero: '',
    logo_url: '',
    rodape_nome: '',
    rodape_cnpj: '',
    rodape_email: '',
    rodape_endereco: '',
  });
  const [configId, setConfigId] = useState<string | null>(null);

  // Frete state
  const [fretes, setFretes] = useState<FreteRow[]>([]);
  const [newFrete, setNewFrete] = useState({ cidade: '', estado: '', valor_frete: '', quantidade_frete_gratis: '', dias_entrega: '1' });

  useEffect(() => {
    if (!organizationId) return;
    supabase
      .from('organizations')
      .select('slug')
      .eq('id', organizationId)
      .maybeSingle()
      .then(({ data }: any) => setOrgSlug(data?.slug ?? null));
  }, [organizationId]);

  const catalogUrl = orgSlug
    ? `https://agronexo.institutomeio.app.br/${orgSlug}/catalogo`
    : '';

  useEffect(() => {
    if (!organizationId) return;
    supabase
      .from('catalogo_config')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle()
      .then(({ data }: any) => {
        if (data) {
          setConfigId(data.id);
          setConfig({
            ativo: data.ativo ?? false,
            modo_compra: data.modo_compra || 'whatsapp',
            titulo_personalizado: data.titulo_personalizado || '',
            descricao: data.descricao || '',
            cor_primaria: data.cor_primaria || '#16a34a',
            whatsapp_numero: data.whatsapp_numero || '',
            logo_url: data.logo_url || '',
            rodape_nome: data.rodape_nome || '',
            rodape_cnpj: data.rodape_cnpj || '',
            rodape_email: data.rodape_email || '',
            rodape_endereco: data.rodape_endereco || '',
          });
        }
      });
    loadFretes();
  }, [organizationId]);

  const loadFretes = async () => {
    if (!organizationId) return;
    const { data } = await supabase
      .from('tabela_frete')
      .select('*')
      .eq('organization_id', organizationId)
      .order('cidade') as any;
    setFretes((data || []) as FreteRow[]);
  };

  const save = async () => {
    if (!organizationId) return;
    setSaving(true);
    try {
      if (configId) {
        await supabase.from('catalogo_config').update(config as any).eq('id', configId);
      } else {
        const { data }: any = await supabase
          .from('catalogo_config')
          .insert({ ...config, organization_id: organizationId } as any)
          .select()
          .single();
        if (data) setConfigId(data.id);
      }
      toast({ title: 'Salvo!', description: 'Configurações do catálogo atualizadas' });
    } catch {
      toast({ title: 'Erro', description: 'Falha ao salvar', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !organizationId) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `catalogo-logos/${organizationId}/logo.${ext}`;
      const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from('product-images').getPublicUrl(path);
      setConfig(p => ({ ...p, logo_url: urlData.publicUrl }));
      toast({ title: 'Logo enviada!' });
    } catch {
      toast({ title: 'Erro ao enviar logo', variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const addFrete = async () => {
    if (!organizationId || !newFrete.cidade || !newFrete.valor_frete) return;
    await supabase.from('tabela_frete').insert({
      organization_id: organizationId,
      cidade: newFrete.cidade,
      estado: newFrete.estado,
      valor_frete: parseFloat(newFrete.valor_frete),
      quantidade_frete_gratis: newFrete.quantidade_frete_gratis ? parseFloat(newFrete.quantidade_frete_gratis) : null,
      dias_entrega: parseInt(newFrete.dias_entrega) || 1,
    } as any);
    setNewFrete({ cidade: '', estado: '', valor_frete: '', quantidade_frete_gratis: '', dias_entrega: '1' });
    loadFretes();
    toast({ title: 'Frete adicionado!' });
  };

  const deleteFrete = async (id: string) => {
    await supabase.from('tabela_frete').delete().eq('id', id);
    loadFretes();
  };

  const copyUrl = async () => {
    await navigator.clipboard.writeText(catalogUrl);
    setCopied(true);
    toast({ title: 'Link copiado!' });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* Config Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="h-5 w-5" />
              Catálogo Online
            </CardTitle>
            <CardDescription>Configure e compartilhe seu catálogo de produtos</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Catálogo Ativo</Label>
              <div className="flex items-center gap-2">
                {config.ativo && <Badge className="bg-green-500/10 text-green-600 border-green-200">Online</Badge>}
                <Switch checked={config.ativo} onCheckedChange={(v) => setConfig((p) => ({ ...p, ativo: v }))} />
              </div>
            </div>

            {catalogUrl && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Link do Catálogo</Label>
                <div className="flex gap-2">
                  <Input value={catalogUrl} readOnly className="font-mono text-xs bg-muted" />
                  <Button variant="outline" size="icon" onClick={copyUrl}>
                    {copied ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                  </Button>
                  <Button variant="outline" size="icon" asChild>
                    <a href={catalogUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              </div>
            )}

            <div>
              <Label>Modo de Compra</Label>
              <Select value={config.modo_compra} onValueChange={(v) => setConfig((p) => ({ ...p, modo_compra: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">Pedido via WhatsApp</SelectItem>
                  <SelectItem value="link">Pedido via Link</SelectItem>
                  <SelectItem value="ambos">Ambos</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>WhatsApp para Pedidos</Label>
              <Input
                placeholder="5511999999999"
                value={config.whatsapp_numero}
                onChange={(e) => setConfig((p) => ({ ...p, whatsapp_numero: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground mt-1">Número com código do país, sem espaços</p>
            </div>

            <Button onClick={save} disabled={saving} className="w-full">Salvar Configurações</Button>
          </CardContent>
        </Card>

        {/* Personalization Card */}
        <Card>
          <CardHeader>
            <CardTitle>Personalização</CardTitle>
            <CardDescription>Customize a aparência do seu catálogo</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Logo upload */}
            <div>
              <Label>Logo do Catálogo</Label>
              <div className="flex items-center gap-3 mt-1">
                {config.logo_url ? (
                  <img src={config.logo_url} alt="Logo" className="h-14 w-14 rounded-lg object-cover border" />
                ) : (
                  <div className="h-14 w-14 rounded-lg border-2 border-dashed flex items-center justify-center text-gray-400">
                    <Store className="h-6 w-6" />
                  </div>
                )}
                <label className="cursor-pointer">
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  <Button variant="outline" size="sm" asChild disabled={uploading}>
                    <span><Upload className="h-3 w-3 mr-1" />{uploading ? 'Enviando...' : 'Upload'}</span>
                  </Button>
                </label>
                {config.logo_url && (
                  <Button variant="ghost" size="sm" onClick={() => setConfig(p => ({ ...p, logo_url: '' }))}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>

            <div>
              <Label>Título</Label>
              <Input
                placeholder="Nome da sua loja"
                value={config.titulo_personalizado}
                onChange={(e) => setConfig((p) => ({ ...p, titulo_personalizado: e.target.value }))}
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea
                placeholder="Descrição do seu catálogo"
                value={config.descricao}
                onChange={(e) => setConfig((p) => ({ ...p, descricao: e.target.value }))}
                rows={2}
              />
            </div>
            <div>
              <Label>Cor Primária</Label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={config.cor_primaria}
                  onChange={(e) => setConfig((p) => ({ ...p, cor_primaria: e.target.value }))}
                  className="h-10 w-14 rounded border cursor-pointer"
                />
                <Input
                  value={config.cor_primaria}
                  onChange={(e) => setConfig((p) => ({ ...p, cor_primaria: e.target.value }))}
                  className="font-mono"
                />
              </div>
            </div>

            {/* Preview */}
            <div className="p-4 rounded-lg overflow-hidden" style={{ background: `linear-gradient(135deg, ${config.cor_primaria}, ${config.cor_primaria}dd)` }}>
              <div className="flex items-center gap-2">
                {config.logo_url && <img src={config.logo_url} alt="" className="h-8 w-8 rounded-full object-cover" />}
                <div>
                  <p className="font-bold text-white text-sm">{config.titulo_personalizado || 'Preview do Catálogo'}</p>
                  <p className="text-xs text-white/70">{config.descricao || 'Descrição da sua loja'}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Footer Info Card */}
        <Card>
          <CardHeader>
            <CardTitle>Rodapé do Catálogo</CardTitle>
            <CardDescription>Dados exibidos no rodapé da página pública</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Nome da Cooperativa</Label>
              <Input
                placeholder="Nome completo"
                value={config.rodape_nome}
                onChange={(e) => setConfig((p) => ({ ...p, rodape_nome: e.target.value }))}
              />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input
                placeholder="00.000.000/0000-00"
                value={config.rodape_cnpj}
                onChange={(e) => setConfig((p) => ({ ...p, rodape_cnpj: e.target.value }))}
              />
            </div>
            <div>
              <Label>E-mail</Label>
              <Input
                placeholder="contato@cooperativa.com"
                value={config.rodape_email}
                onChange={(e) => setConfig((p) => ({ ...p, rodape_email: e.target.value }))}
              />
            </div>
            <div>
              <Label>Endereço</Label>
              <Textarea
                placeholder="Rua, Nº, Bairro, Cidade - UF"
                value={config.rodape_endereco}
                onChange={(e) => setConfig((p) => ({ ...p, rodape_endereco: e.target.value }))}
                rows={2}
              />
            </div>
            <Button onClick={save} disabled={saving} className="w-full">Salvar Dados do Rodapé</Button>
          </CardContent>
        </Card>
      </div>

      {/* Shipping Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Tabela de Frete
          </CardTitle>
          <CardDescription>Configure os valores de entrega por cidade</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add new */}
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
            <div>
              <Label className="text-xs">Cidade *</Label>
              <Input value={newFrete.cidade} onChange={e => setNewFrete(p => ({ ...p, cidade: e.target.value }))} placeholder="Cidade" />
            </div>
            <div>
              <Label className="text-xs">Estado</Label>
              <Input value={newFrete.estado} onChange={e => setNewFrete(p => ({ ...p, estado: e.target.value }))} placeholder="UF" maxLength={2} />
            </div>
            <div>
              <Label className="text-xs">Valor Frete (R$) *</Label>
              <Input type="number" value={newFrete.valor_frete} onChange={e => setNewFrete(p => ({ ...p, valor_frete: e.target.value }))} placeholder="10.00" />
            </div>
            <div>
              <Label className="text-xs">Frete Grátis acima (R$)</Label>
              <Input type="number" value={newFrete.quantidade_frete_gratis} onChange={e => setNewFrete(p => ({ ...p, quantidade_frete_gratis: e.target.value }))} placeholder="100.00" />
            </div>
            <div>
              <Label className="text-xs">Dias Entrega</Label>
              <Input type="number" value={newFrete.dias_entrega} onChange={e => setNewFrete(p => ({ ...p, dias_entrega: e.target.value }))} placeholder="1" />
            </div>
            <Button onClick={addFrete} disabled={!newFrete.cidade || !newFrete.valor_frete}>
              <Plus className="h-4 w-4 mr-1" /> Adicionar
            </Button>
          </div>

          {/* Table */}
          {fretes.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cidade</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Frete</TableHead>
                  <TableHead>Grátis acima de</TableHead>
                  <TableHead>Dias</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fretes.map(f => (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium">{f.cidade}</TableCell>
                    <TableCell>{f.estado}</TableCell>
                    <TableCell>R$ {Number(f.valor_frete).toFixed(2)}</TableCell>
                    <TableCell>{f.quantidade_frete_gratis ? `R$ ${Number(f.quantidade_frete_gratis).toFixed(2)}` : '-'}</TableCell>
                    <TableCell>{f.dias_entrega}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => deleteFrete(f.id)}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {fretes.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhuma cidade cadastrada. Adicione cidades para calcular frete automaticamente.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CatalogoConfigTab;
