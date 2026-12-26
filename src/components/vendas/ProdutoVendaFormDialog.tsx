import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Upload, X } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  price_per_unit: number;
  image_url?: string | null;
  estoque_venda: number;
  descricao_catalogo?: string | null;
  disponivel_catalogo: boolean;
  codigo?: string | null;
  ncm?: string | null;
  cest?: string | null;
  cfop_padrao?: string | null;
  origem?: string | null;
  cst_padrao?: string | null;
  csosn_padrao?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  onSaved: () => void;
}

const ProdutoVendaFormDialog = ({ open, onOpenChange, product, onSaved }: Props) => {
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [description, setDescription] = useState('');
  const [available, setAvailable] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fiscal, setFiscal] = useState({ codigo: '', ncm: '', cest: '', cfop_padrao: '', origem: '0', cst_padrao: '', csosn_padrao: '' });

  useEffect(() => {
    if (product) {
      setPrice(String(product.price_per_unit || 0));
      setStock(String(product.estoque_venda || 0));
      setDescription(product.descricao_catalogo || '');
      setAvailable(product.disponivel_catalogo || false);
      setImageUrl(product.image_url || null);
      setFiscal({
        codigo: (product as any).codigo || '',
        ncm: (product as any).ncm || '',
        cest: (product as any).cest || '',
        cfop_padrao: (product as any).cfop_padrao || '',
        origem: (product as any).origem || '0',
        cst_padrao: (product as any).cst_padrao || '',
        csosn_padrao: (product as any).csosn_padrao || '',
      });
    }
  }, [product]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !product) return;
    setUploading(true);
    const ext = file.name.split('.').pop();
    const path = `${product.id}.${ext}`;
    const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true });
    if (error) {
      toast.error('Erro ao enviar imagem');
      setUploading(false);
      return;
    }
    const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
    setImageUrl(pub.publicUrl);
    setUploading(false);
  };

  const handleSave = async () => {
    if (!product) return;
    setSaving(true);
    const { error } = await supabase
      .from('products')
      .update({
        price_per_unit: parseFloat(price) || 0,
        estoque_venda: parseFloat(stock) || 0,
        descricao_catalogo: description || null,
        disponivel_catalogo: available,
        image_url: imageUrl,
        codigo: fiscal.codigo || null,
        ncm: fiscal.ncm ? fiscal.ncm.replace(/\D/g, '') : null,
        cest: fiscal.cest ? fiscal.cest.replace(/\D/g, '') : null,
        cfop_padrao: fiscal.cfop_padrao || null,
        origem: fiscal.origem || null,
        cst_padrao: fiscal.cst_padrao || null,
        csosn_padrao: fiscal.csosn_padrao || null,
      } as any)
      .eq('id', product.id);

    if (error) {
      toast.error('Erro ao salvar produto');
    } else {
      toast.success('Produto atualizado');
      onSaved();
      onOpenChange(false);
    }
    setSaving(false);
  };

  if (!product) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Produto — {product.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 rounded-md border bg-muted flex items-center justify-center overflow-hidden shrink-0">
              {imageUrl ? (
                <img src={imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-3xl">🌿</span>
              )}
            </div>
            <div className="flex-1 space-y-1">
              <Label>Imagem</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" asChild disabled={uploading}>
                  <label className="cursor-pointer">
                    <Upload className="h-4 w-4 mr-1" />
                    {uploading ? 'Enviando...' : 'Upload'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                </Button>
                {imageUrl && (
                  <Button variant="ghost" size="sm" onClick={() => setImageUrl(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Preço de Venda (R$)</Label>
              <Input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Estoque Disponível</Label>
              <Input type="number" step="0.01" value={stock} onChange={(e) => setStock(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Descrição para o Catálogo</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Descrição que aparecerá no catálogo público" />
          </div>

          <div className="space-y-3 rounded-md border p-3">
            <Label className="text-sm font-semibold">Dados fiscais (usados na emissão de nota)</Label>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Código interno</Label>
                <Input value={fiscal.codigo} onChange={(e) => setFiscal({ ...fiscal, codigo: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>NCM</Label>
                <Input value={fiscal.ncm} maxLength={8} onChange={(e) => setFiscal({ ...fiscal, ncm: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>CEST</Label>
                <Input value={fiscal.cest} maxLength={7} onChange={(e) => setFiscal({ ...fiscal, cest: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>CFOP padrão</Label>
                <Input value={fiscal.cfop_padrao} maxLength={4} placeholder="5102" onChange={(e) => setFiscal({ ...fiscal, cfop_padrao: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Origem</Label>
                <Input value={fiscal.origem} maxLength={1} placeholder="0" onChange={(e) => setFiscal({ ...fiscal, origem: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>CST padrão</Label>
                <Input value={fiscal.cst_padrao} maxLength={3} placeholder="00" onChange={(e) => setFiscal({ ...fiscal, cst_padrao: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>CSOSN padrão</Label>
                <Input value={fiscal.csosn_padrao} maxLength={3} placeholder="102" onChange={(e) => setFiscal({ ...fiscal, csosn_padrao: e.target.value })} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Switch checked={available} onCheckedChange={setAvailable} />
            <Label>Disponível no Catálogo</Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProdutoVendaFormDialog;
