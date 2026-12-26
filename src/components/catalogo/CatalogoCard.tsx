import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Minus } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  price_per_unit: number;
  image_url?: string | null;
  estoque_venda?: number;
  descricao_catalogo?: string | null;
}

interface CatalogoCardProps {
  product: Product;
  corPrimaria: string;
  onAdd: (product: Product) => void;
  onUpdateQty: (id: string, delta: number) => void;
  cartQty: number;
}

const CatalogoCard = ({ product, corPrimaria, onAdd, onUpdateQty, cartQty }: CatalogoCardProps) => {
  const maxStock = product.estoque_venda || 0;
  const esgotado = maxStock <= 0;

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-all duration-200 group">
      <div className="aspect-square bg-gray-100 flex items-center justify-center overflow-hidden relative">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <span className="text-5xl">🌿</span>
        )}
        {esgotado && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="text-white font-bold text-sm bg-red-500 px-3 py-1 rounded-full">Esgotado</span>
          </div>
        )}
        {!esgotado && maxStock <= 5 && (
          <span className="absolute top-2 right-2 text-xs bg-orange-500 text-white px-2 py-0.5 rounded-full">
            Últimas {maxStock}un
          </span>
        )}
      </div>
      <CardContent className="p-3 space-y-1.5">
        <p className="text-[10px] text-gray-400 uppercase tracking-wider">{product.category}</p>
        <h3 className="font-semibold text-sm leading-tight line-clamp-2">{product.name}</h3>
        {product.descricao_catalogo && (
          <p className="text-xs text-gray-500 line-clamp-2">{product.descricao_catalogo}</p>
        )}
        <div className="flex items-center justify-between pt-1">
          <p className="font-bold text-base" style={{ color: corPrimaria }}>
            R$ {product.price_per_unit.toFixed(2)}
            <span className="text-xs font-normal text-gray-400">/{product.unit}</span>
          </p>
        </div>
        <div className="pt-1">
          {cartQty > 0 ? (
            <div className="flex items-center justify-between gap-1">
              <Button
                variant="outline" size="icon" className="h-8 w-8"
                onClick={() => {
                  if (cartQty <= 1) {
                    // remove from cart handled by parent
                  }
                  onUpdateQty(product.id, -1);
                }}
              >
                <Minus className="h-3 w-3" />
              </Button>
              <span className="font-semibold text-sm min-w-[2rem] text-center">{cartQty}</span>
              <Button
                variant="outline" size="icon" className="h-8 w-8"
                onClick={() => onUpdateQty(product.id, 1)}
                disabled={cartQty >= maxStock}
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              className="w-full text-white text-xs"
              style={{ backgroundColor: corPrimaria }}
              onClick={() => onAdd(product)}
              disabled={esgotado}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Adicionar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default CatalogoCard;
