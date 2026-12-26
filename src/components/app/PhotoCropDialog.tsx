import { useCallback, useState } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSave: (dataUrl: string) => Promise<void> | void;
}

async function cropToDataUrl(imageSrc: string, area: Area): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = imageSrc;
  });
  const canvas = document.createElement('canvas');
  const targetW = 600;
  const targetH = 800; // 3:4
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.9);
}

export default function PhotoCropDialog({ open, onOpenChange, onSave }: Props) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  const onCropComplete = useCallback((_: Area, areaPx: Area) => setCroppedArea(areaPx), []);

  const handleFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { alert('Arquivo maior que 8 MB'); return; }
    const reader = new FileReader();
    reader.onload = () => setImageSrc(reader.result as string);
    reader.readAsDataURL(f);
  };

  const handleSave = async () => {
    if (!imageSrc || !croppedArea) return;
    setSaving(true);
    try {
      const dataUrl = await cropToDataUrl(imageSrc, croppedArea);
      await onSave(dataUrl);
      setImageSrc(null); setZoom(1); setCrop({ x: 0, y: 0 });
      onOpenChange(false);
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Foto da carteirinha</DialogTitle></DialogHeader>
        {!imageSrc ? (
          <div className="space-y-3">
            <Label>Selecione uma foto (3x4)</Label>
            <Input type="file" accept="image/*" capture="user" onChange={(e) => handleFile(e.target.files?.[0])} />
            <p className="text-xs text-muted-foreground">Você poderá recortar e ajustar antes de salvar.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative w-full h-72 bg-muted rounded-md overflow-hidden">
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                aspect={3 / 4}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            </div>
            <div>
              <Label className="text-xs">Zoom</Label>
              <Slider value={[zoom]} min={1} max={3} step={0.05} onValueChange={(v) => setZoom(v[0])} />
            </div>
          </div>
        )}
        <DialogFooter>
          {imageSrc && <Button variant="outline" onClick={() => setImageSrc(null)} disabled={saving}>Trocar</Button>}
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!imageSrc || saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
