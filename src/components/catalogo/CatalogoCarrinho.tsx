import React from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Minus, Plus, Trash2, ShoppingBag } from 'lucide-react';

export interface CartItem {
  id: string;
  name: string;
  unit: string;
  price_per_unit: number;
  quantity: number;
  max_stock?: number;
}

interface CatalogoCarrinhoProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CartItem[];
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onCheckout: () => void;
  corPrimaria: string;
}

const CatalogoCarrinho = ({ open, onOpenChange, items, onUpdateQty, onRemove, onCheckout, corPrimaria }: CatalogoCarrinhoProps) => {
  const total = items.reduce((sum, item) => sum + item.price_per_unit * item.quantity, 0);
  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col p-0 w-full sm:max-w-md">
        <SheetHeader className="p-4 border-b" style={{ backgroundColor: `${corPrimaria}10` }}>
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" style={{ color: corPrimaria }} />
            Carrinho ({totalItems} {totalItems === 1 ? 'item' : 'itens'})
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-3">
            {items.length === 0 && (
              <div className="text-center py-12">
                <ShoppingBag className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500">Seu carrinho está vazio</p>
                <p className="text-xs text-gray-400 mt-1">Adicione produtos do catálogo</p>
              </div>
            )}
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-3 p-3 rounded-lg border bg-white">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{item.name}</p>
                  <p className="text-xs text-gray-500">
                    R$ {item.price_per_unit.toFixed(2)}/{item.unit}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => onUpdateQty(item.id, -1)}>
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                  <Button
                    variant="outline" size="icon" className="h-7 w-7"
                    onClick={() => onUpdateQty(item.id, 1)}
                    disabled={item.quantity >= (item.max_stock || 999)}
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
                <p className="font-semibold text-sm w-20 text-right" style={{ color: corPrimaria }}>
                  R$ {(item.price_per_unit * item.quantity).toFixed(2)}
                </p>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-700" onClick={() => onRemove(item.id)}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>

        {items.length > 0 && (
          <div className="border-t p-4 space-y-3 bg-white">
            <div className="flex justify-between font-bold text-lg">
              <span>Subtotal</span>
              <span style={{ color: corPrimaria }}>R$ {total.toFixed(2)}</span>
            </div>
            <Button
              className="w-full text-white h-12 text-base font-semibold"
              style={{ backgroundColor: corPrimaria }}
              onClick={onCheckout}
            >
              Finalizar Pedido
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default CatalogoCarrinho;
