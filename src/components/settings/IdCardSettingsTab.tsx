import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useIdCardSettings, DEFAULT_ID_CARD_SETTINGS, IdCardSettings, IdCardLayout, IdCardLogoPosition } from '@/hooks/useIdCardSettings';
import IdCardPreview from '@/components/IdCardPreview';
import { useToast } from '@/hooks/use-toast';
import { IdCard, RotateCcw, Save } from 'lucide-react';

const LAYOUTS: { id: IdCardLayout; label: string; desc: string }[] = [
  { id: 'classic', label: 'Clássico', desc: 'Topo colorido + dados em destaque' },
  { id: 'modern', label: 'Moderno', desc: 'Foto em coluna lateral, fundo colorido' },
  { id: 'minimal', label: 'Minimalista', desc: 'Fundo branco, linha de acento no topo' },
];

const LOGO_POSITIONS: { id: IdCardLogoPosition; label: string }[] = [
  { id: 'top_left', label: 'Superior esquerdo' },
  { id: 'top_right', label: 'Superior direito' },
  { id: 'bottom_left', label: 'Inferior esquerdo' },
  { id: 'bottom_right', label: 'Inferior direito' },
];

const COLOR_FIELDS: { key: keyof IdCardSettings; label: string; desc: string }[] = [
  { key: 'color_primary', label: 'Cor primária', desc: 'Cor principal do cartão' },
  { key: 'color_secondary', label: 'Cor secundária', desc: 'Badge e detalhes' },
  { key: 'color_light_bg', label: 'Fundo claro', desc: 'Área da foto / placeholder' },
  { key: 'color_label', label: 'Cor dos labels', desc: 'Texto pequeno dos campos' },
  { key: 'color_text_on_primary', label: 'Texto sobre cor', desc: 'Sobre a área colorida' },
  { key: 'color_text_on_white', label: 'Texto sobre branco', desc: 'Sobre área branca' },
];

const ColorPicker = ({ value, onChange, label, desc }: { value: string; onChange: (v: string) => void; label: string; desc: string }) => (
  <div className="space-y-1">
    <Label className="text-xs">{label}</Label>
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-12 rounded border border-input cursor-pointer bg-transparent"
      />
      <Input
        value={value.toUpperCase()}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 font-mono text-xs"
        maxLength={7}
      />
    </div>
    <p className="text-[10px] text-muted-foreground">{desc}</p>
  </div>
);

const IdCardSettingsTab: React.FC = () => {
  const { currentOrganization } = useOrganization();
  const { settings, loading, saving, save, reset } = useIdCardSettings(currentOrganization?.id ?? null);
  const [draft, setDraft] = useState<IdCardSettings | null>(null);
  const { toast } = useToast();

  useEffect(() => { if (settings) setDraft(settings); }, [settings]);

  if (loading || !draft) {
    return <Card><CardContent className="py-12 text-center text-muted-foreground">Carregando…</CardContent></Card>;
  }

  const update = <K extends keyof IdCardSettings>(key: K, value: IdCardSettings[K]) =>
    setDraft(prev => prev ? { ...prev, [key]: value } : prev);

  const handleSave = async () => {
    if (!draft) return;
    const { error } = await save(draft);
    if (error) {
      toast({ title: 'Erro ao salvar', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Configurações salvas' });
    }
  };

  const handleReset = () => {
    if (!currentOrganization) return;
    setDraft({ organization_id: currentOrganization.id, ...DEFAULT_ID_CARD_SETTINGS });
    reset();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5" />
          Personalizar Carteirinhas
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Configure layout, cores e posição do logo. O PDF é gerado no tamanho real de cartão (85 × 54 mm).
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          {/* === Form === */}
          <div className="space-y-6">
            <div>
              <Label className="mb-2 block">Layout</Label>
              <RadioGroup
                value={draft.layout_variant}
                onValueChange={(v) => update('layout_variant', v as IdCardLayout)}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {LAYOUTS.map(l => (
                  <label
                    key={l.id}
                    className={`border rounded-md p-3 cursor-pointer transition ${draft.layout_variant === l.id ? 'border-primary ring-2 ring-primary/30' : 'border-input'}`}
                  >
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value={l.id} id={`lay-${l.id}`} />
                      <span className="font-medium text-sm">{l.label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{l.desc}</p>
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div>
              <Label className="mb-2 block">Posição do logo</Label>
              <RadioGroup
                value={draft.logo_position}
                onValueChange={(v) => update('logo_position', v as IdCardLogoPosition)}
                className="grid grid-cols-2 gap-2"
              >
                {LOGO_POSITIONS.map(p => (
                  <label key={p.id} className={`border rounded-md p-2 text-sm cursor-pointer flex items-center gap-2 ${draft.logo_position === p.id ? 'border-primary ring-2 ring-primary/30' : 'border-input'}`}>
                    <RadioGroupItem value={p.id} id={`lp-${p.id}`} />
                    {p.label}
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div>
              <Label className="mb-2 block">Cores</Label>
              <div className="grid grid-cols-2 gap-3">
                {COLOR_FIELDS.map(f => (
                  <ColorPicker
                    key={f.key}
                    label={f.label}
                    desc={f.desc}
                    value={(draft as any)[f.key]}
                    onChange={(v) => update(f.key, v as any)}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Validade (meses)</Label>
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={draft.validity_months}
                  onChange={(e) => update('validity_months', parseInt(e.target.value) || 12)}
                />
              </div>
              <div className="space-y-2 pt-5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Mostrar código de barras</Label>
                  <Switch checked={draft.show_barcode} onCheckedChange={(v) => update('show_barcode', v)} />
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Mostrar assinaturas (verso)</Label>
                  <Switch checked={draft.show_signatures} onCheckedChange={(v) => update('show_signatures', v)} />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={handleReset}>
                <RotateCcw className="h-4 w-4 mr-2" /> Restaurar padrão
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                <Save className="h-4 w-4 mr-2" /> {saving ? 'Salvando...' : 'Salvar'}
              </Button>
            </div>
          </div>

          {/* === Preview === */}
          <div className="lg:sticky lg:top-4 space-y-3">
            <Label className="text-sm">Pré-visualização (85 × 54 mm)</Label>
            <div className="bg-muted/40 rounded-md p-6 flex justify-center">
              <IdCardPreview
                settings={draft}
                cooperativeName={currentOrganization?.name || 'COOPERATIVA'}
                logoUrl={(currentOrganization as any)?.logo_url || null}
                width={380}
              />
            </div>
            <p className="text-xs text-muted-foreground text-center">
              O PDF é exportado no formato exato de cartão de crédito (85,6 × 54 mm).
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default IdCardSettingsTab;
