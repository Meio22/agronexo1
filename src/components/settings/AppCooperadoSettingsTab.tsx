import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Smartphone, Copy, Upload, ExternalLink, Info, Sprout } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganization } from '@/contexts/OrganizationContext';
import { buildAppUrl, buildPublicAppUrl, APEX_DOMAIN } from '@/lib/appUrl';
import { toast } from 'sonner';

const BUCKET = 'cooperative-participation';

export default function AppCooperadoSettingsTab() {
  const { currentOrganization, refetch, isOrgAdmin } = useOrganization();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    logo_url: '' as string | null,
    app_display_name: '',
    app_primary_color: '#16a34a',
    app_welcome_message: '',
  });

  useEffect(() => {
    if (!currentOrganization) return;
    (async () => {
      const { data } = await supabase
        .from('organizations')
        .select('logo_url, app_display_name, app_primary_color, app_welcome_message')
        .eq('id', currentOrganization.id)
        .maybeSingle();
      if (data) {
        setForm({
          logo_url: data.logo_url ?? null,
          app_display_name: data.app_display_name ?? '',
          app_primary_color: data.app_primary_color ?? '#16a34a',
          app_welcome_message: data.app_welcome_message ?? '',
        });
      }
    })();
  }, [currentOrganization?.id]);

  if (!currentOrganization) {
    return <p className="text-muted-foreground">Selecione uma organização para personalizar o app.</p>;
  }

  const canEdit = isOrgAdmin();
  const slug = currentOrganization.slug;
  const productionUrl = buildPublicAppUrl(slug, '/app/login');
  const previewUrl = buildAppUrl(slug, '/app/login');

  const handleUpload = async (file: File) => {
    if (!currentOrganization) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione um arquivo de imagem.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Imagem muito grande (máx. 2 MB).');
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `branding/${currentOrganization.id}/logo-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
      setForm((f) => ({ ...f, logo_url: pub.publicUrl }));
      toast.success('Logo carregado. Clique em Salvar para aplicar.');
    } catch (e: any) {
      toast.error('Erro ao enviar logo: ' + e.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!currentOrganization) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          logo_url: form.logo_url || null,
          app_display_name: form.app_display_name.trim() || null,
          app_primary_color: form.app_primary_color || null,
          app_welcome_message: form.app_welcome_message.trim() || null,
        })
        .eq('id', currentOrganization.id);
      if (error) throw error;
      toast.success('Personalização salva!');
      await refetch();
    } catch (e: any) {
      toast.error('Erro ao salvar: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Link copiado!');
  };

  const displayName = form.app_display_name || currentOrganization.name;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            URL do App do Cooperado
          </CardTitle>
          <CardDescription>
            Compartilhe este link com seus cooperados. Cada cooperativa tem um endereço próprio dentro do domínio.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs uppercase text-muted-foreground">URL pública (produção)</Label>
            <div className="flex gap-2 mt-1">
              <Input readOnly value={productionUrl} className="font-mono text-sm" />
              <Button type="button" variant="outline" size="icon" onClick={() => copy(productionUrl)}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="icon" asChild>
                <a href={productionUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a>
              </Button>
            </div>
          </div>

          <div>
            <Label className="text-xs uppercase text-muted-foreground">Link de teste (preview atual)</Label>
            <div className="flex gap-2 mt-1">
              <Input readOnly value={previewUrl} className="font-mono text-sm" />
              <Button type="button" variant="outline" size="icon" onClick={() => copy(previewUrl)}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="icon" asChild>
                <a href={previewUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a>
              </Button>
            </div>
          </div>

          <div className="flex gap-2 p-3 rounded-lg bg-muted text-sm">
            <Info className="h-4 w-4 mt-0.5 flex-shrink-0 text-muted-foreground" />
            <p className="text-muted-foreground">
              O endereço público da sua cooperativa é <span className="font-mono">{APEX_DOMAIN}/{slug}/app/login</span>.
              Nenhuma configuração extra de DNS é necessária — basta divulgar o link.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Personalização visual</CardTitle>
          <CardDescription>
            Estas configurações aparecem na tela de login e dentro do app do cooperado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="display_name">Nome exibido no app</Label>
                <Input
                  id="display_name"
                  value={form.app_display_name}
                  onChange={(e) => setForm((f) => ({ ...f, app_display_name: e.target.value }))}
                  placeholder={currentOrganization.name}
                  disabled={!canEdit}
                  maxLength={60}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Padrão: {currentOrganization.name}
                </p>
              </div>

              <div>
                <Label htmlFor="primary_color">Cor principal</Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    id="primary_color"
                    type="color"
                    value={form.app_primary_color}
                    onChange={(e) => setForm((f) => ({ ...f, app_primary_color: e.target.value }))}
                    disabled={!canEdit}
                    className="w-16 h-10 p-1 cursor-pointer"
                  />
                  <Input
                    value={form.app_primary_color}
                    onChange={(e) => setForm((f) => ({ ...f, app_primary_color: e.target.value }))}
                    disabled={!canEdit}
                    placeholder="#16a34a"
                    className="font-mono"
                    maxLength={7}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="welcome">Mensagem de boas-vindas (opcional)</Label>
                <Textarea
                  id="welcome"
                  value={form.app_welcome_message}
                  onChange={(e) => setForm((f) => ({ ...f, app_welcome_message: e.target.value }))}
                  placeholder="Acesse com seu CPF e senha"
                  disabled={!canEdit}
                  maxLength={200}
                  rows={3}
                />
              </div>

              <div>
                <Label>Logo</Label>
                <div className="flex items-center gap-3 mt-1">
                  <div className="w-16 h-16 rounded-xl border bg-muted flex items-center justify-center overflow-hidden">
                    {form.logo_url ? (
                      <img src={form.logo_url} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <Sprout className="h-7 w-7 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                    />
                    <Button type="button" variant="outline" disabled={!canEdit || uploading} onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-4 w-4 mr-2" />
                      {uploading ? 'Enviando...' : 'Trocar logo'}
                    </Button>
                    {form.logo_url && canEdit && (
                      <Button type="button" variant="ghost" onClick={() => setForm((f) => ({ ...f, logo_url: null }))}>
                        Remover
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-1">PNG/JPG até 2 MB.</p>
              </div>
            </div>

            {/* Preview */}
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Pré-visualização da tela de login</Label>
              <div
                className="mt-2 rounded-xl border p-6 flex items-center justify-center min-h-[360px]"
                style={{
                  background: `linear-gradient(135deg, ${form.app_primary_color}1a, hsl(var(--background)))`,
                }}
              >
                <div className="w-full max-w-[260px] bg-card rounded-xl border shadow-sm p-5 text-center space-y-3">
                  <div
                    className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center overflow-hidden text-white"
                    style={{ backgroundColor: form.app_primary_color }}
                  >
                    {form.logo_url ? (
                      <img src={form.logo_url} alt={displayName} className="w-full h-full object-cover" />
                    ) : (
                      <Sprout className="h-6 w-6" />
                    )}
                  </div>
                  <div className="font-semibold text-sm">{displayName}</div>
                  <div className="text-xs text-muted-foreground">
                    {form.app_welcome_message || 'Acesse com seu CPF e senha'}
                  </div>
                  <div className="space-y-2 text-left">
                    <div className="h-8 rounded border bg-muted" />
                    <div className="h-8 rounded border bg-muted" />
                  </div>
                  <div
                    className="h-9 rounded text-white text-xs flex items-center justify-center font-medium"
                    style={{ backgroundColor: form.app_primary_color }}
                  >
                    Entrar
                  </div>
                </div>
              </div>
            </div>
          </div>

          {canEdit ? (
            <div className="flex justify-end">
              <Button onClick={handleSave} disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar personalização'}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Apenas Owner e Admin da cooperativa podem editar a personalização.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
