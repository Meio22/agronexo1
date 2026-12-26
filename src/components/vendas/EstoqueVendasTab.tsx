import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Package, DollarSign, ShoppingBag, Pencil, Receipt } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import ProdutoVendaFormDialog from './ProdutoVendaFormDialog';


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
}

const EstoqueVendasTab = () => {
  const organizationId = useOrganizationId();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editProduct, setEditProduct] = useState<Product | null>(null);


  const fetchProducts = async () => {
    if (!organizationId) return;
    setLoading(true);
    const { data } = await supabase
      .from('products')
      .select('id, name, category, unit, price_per_unit, image_url, estoque_venda, descricao_catalogo, disponivel_catalogo')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name') as any;
    setProducts((data || []) as Product[]);
    setLoading(false);
  };

  useEffect(() => { fetchProducts(); }, [organizationId]);

  const toggleCatalogo = async (product: Product) => {
    const { error } = await supabase
      .from('products')
      .update({ disponivel_catalogo: !product.disponivel_catalogo } as any)
      .eq('id', product.id);
    if (error) { toast.error('Erro ao atualizar'); return; }
    setProducts(prev => prev.map(p => p.id === product.id ? { ...p, disponivel_catalogo: !p.disponivel_catalogo } : p));
  };

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase())
  );

  const catalogCount = products.filter(p => p.disponivel_catalogo).length;
  const totalStock = products.reduce((s, p) => s + (p.estoque_venda || 0), 0);
  const totalValue = products.reduce((s, p) => s + (p.estoque_venda || 0) * (p.price_per_unit || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" className="gap-2" onClick={() => navigate('/nfe?tab=emit')}>
          <Receipt className="h-4 w-4" />
          Emitir NFe
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        <Card>
          <CardContent className="pt-6 flex items-center gap-4">
            <div className="p-3 rounded-full bg-primary/10"><ShoppingBag className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Produtos no Catálogo</p>
              <p className="text-2xl font-bold">{catalogCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center gap-4">
            <div className="p-3 rounded-full bg-primary/10"><Package className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Estoque Total</p>
              <p className="text-2xl font-bold">{totalStock.toLocaleString('pt-BR')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center gap-4">
            <div className="p-3 rounded-full bg-primary/10"><DollarSign className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Valor do Estoque</p>
              <p className="text-2xl font-bold">R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Buscar produto..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>
      ) : (
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Foto</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead className="text-right">Estoque</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead className="text-center">Catálogo</TableHead>
                <TableHead className="w-16"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Nenhum produto encontrado</TableCell></TableRow>
              ) : filtered.map(product => (
                <TableRow key={product.id}>
                  <TableCell>
                    <div className="h-10 w-10 rounded bg-muted flex items-center justify-center overflow-hidden">
                      {product.image_url ? <img src={product.image_url} alt="" className="h-full w-full object-cover" /> : <span>🌿</span>}
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell><Badge variant="outline">{product.category}</Badge></TableCell>
                  <TableCell>{product.unit}</TableCell>
                  <TableCell className="text-right">{(product.estoque_venda || 0).toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="text-right">R$ {(product.price_per_unit || 0).toFixed(2)}</TableCell>
                  <TableCell className="text-center">
                    <Switch checked={product.disponivel_catalogo} onCheckedChange={() => toggleCatalogo(product)} />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => setEditProduct(product)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ProdutoVendaFormDialog open={!!editProduct} onOpenChange={(o) => { if (!o) setEditProduct(null); }} product={editProduct} onSaved={fetchProducts} />
    </div>
  );
};

export default EstoqueVendasTab;
