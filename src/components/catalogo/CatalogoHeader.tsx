import React from 'react';
import { ShoppingCart, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CatalogoHeaderProps {
  titulo: string;
  descricao: string;
  corPrimaria: string;
  cartCount: number;
  onCartClick: () => void;
  logoUrl?: string | null;
}

const CatalogoHeader = ({ titulo, descricao, corPrimaria, cartCount, onCartClick, logoUrl }: CatalogoHeaderProps) => {
  return (
    <header
      className="sticky top-0 z-50 shadow-md"
      style={{ background: `linear-gradient(135deg, ${corPrimaria}, ${corPrimaria}dd)` }}
    >
      <div className="container mx-auto px-4 py-4 flex items-center justify-between max-w-6xl">
        <div className="flex items-center gap-3">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo" className="h-14 w-auto max-w-[120px] object-contain rounded-lg bg-white/90 p-1.5 shadow-sm" />
          ) : (
            <div className="h-14 w-14 rounded-lg bg-white/20 flex items-center justify-center border-2 border-white/30">
              <Store className="h-7 w-7 text-white" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-white">{titulo}</h1>
            {descricao && <p className="text-sm text-white/80">{descricao}</p>}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-white hover:bg-white/20"
          onClick={onCartClick}
        >
          <ShoppingCart className="h-5 w-5" />
          {cartCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-xs font-bold text-white flex items-center justify-center">
              {cartCount}
            </span>
          )}
        </Button>
      </div>
    </header>
  );
};

export default CatalogoHeader;
