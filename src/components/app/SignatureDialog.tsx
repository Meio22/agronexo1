import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eraser } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSave: (dataUrl: string) => Promise<void> | void;
}

const WIDTH = 600;
const HEIGHT = 200;

export default function SignatureDialog({ open, onOpenChange, onSave }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const hasInk = useRef(false);
  const [tab, setTab] = useState<'draw' | 'upload'>('draw');
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111';
    hasInk.current = false;
  }, [open, tab]);

  const pos = (e: PointerEvent | React.PointerEvent) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  };

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = pos(e);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const c = canvasRef.current!;
    const ctx = c.getContext('2d')!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.current!.x, last.current!.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    hasInk.current = true;
  };
  const onUp = () => { drawing.current = false; last.current = null; };

  const clear = () => {
    const c = canvasRef.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    hasInk.current = false;
  };

  const handleUpload = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { alert('Imagem maior que 2 MB'); return; }
    const r = new FileReader();
    r.onload = () => setUploadedDataUrl(r.result as string);
    r.readAsDataURL(f);
  };

  const handleSave = async () => {
    let dataUrl: string | null = null;
    if (tab === 'draw') {
      if (!hasInk.current) { alert('Desenhe a assinatura antes de salvar'); return; }
      dataUrl = canvasRef.current!.toDataURL('image/png');
    } else {
      if (!uploadedDataUrl) { alert('Envie uma imagem'); return; }
      dataUrl = uploadedDataUrl;
    }
    setSaving(true);
    try {
      await onSave(dataUrl!);
      setUploadedDataUrl(null);
      onOpenChange(false);
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Registrar assinatura</DialogTitle></DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="draw">Desenhar</TabsTrigger>
            <TabsTrigger value="upload">Enviar imagem</TabsTrigger>
          </TabsList>
          <TabsContent value="draw" className="space-y-2">
            <div className="rounded-md border bg-white">
              <canvas
                ref={canvasRef}
                width={WIDTH}
                height={HEIGHT}
                className="w-full h-44 touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerLeave={onUp}
              />
            </div>
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted-foreground">Assine com o dedo ou mouse.</p>
              <Button variant="outline" size="sm" onClick={clear}>
                <Eraser className="h-4 w-4 mr-1" />Limpar
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="upload" className="space-y-2">
            <Label>Imagem da assinatura (PNG/JPG, fundo claro)</Label>
            <Input type="file" accept="image/*" onChange={(e) => handleUpload(e.target.files?.[0])} />
            {uploadedDataUrl && (
              <div className="rounded-md border bg-white p-2 flex justify-center">
                <img src={uploadedDataUrl} alt="prévia" className="max-h-32" />
              </div>
            )}
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
