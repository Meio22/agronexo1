import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import CatalogoHeader from '@/components/catalogo/CatalogoHeader';
import CatalogoCard from '@/components/catalogo/CatalogoCard';
import CatalogoCarrinho, { CartItem } from '@/components/catalogo/CatalogoCarrinho';
import CatalogoCheckout from '@/components/catalogo/CatalogoCheckout';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, ShoppingBag } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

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

interface CatalogoConfig {
  ativo: boolean;
  modo_compra: string;
  titulo_personalizado: string;
  descricao: string;
  cor_primaria: string;
  whatsapp_numero: string;
  logo_url: string | null;
  rodape_nome: string;
  rodape_cnpj: string;
  rodape_email: string;
  rodape_endereco: string;
}

const CART_KEY = 'catalogo_cart_';

const CatalogoPublico = () => {
  // Supports both /:orgSlug/catalogo (new) and legacy callers using organizationId.
  const params = useParams<{ orgSlug?: string; organizationId?: string }>();
  const orgSlug = params.orgSlug ?? null;
  const [organizationId, setOrganizationId] = useState<string | null>(
    params.organizationId ?? null
  );
  const [slugError, setSlugError] = useState<'not_found' | 'network' | null>(null);
  const [config, setConfig] = useState<CatalogoConfig | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);

  // Resolve organizationId from slug via the existing edge function.
  useEffect(() => {
    if (!orgSlug || organizationId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${SUPABASE_URL}/functions/v1/resolve-org-by-slug?slug=${encodeURIComponent(orgSlug)}`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            },
          },
        );
        if (cancelled) return;
        if (res.status === 404) {
          setSlugError('not_found');
          setLoading(false);
        } else if (!res.ok) {
          setSlugError('network');
          setLoading(false);
        } else {
          const data = await res.json();
          setOrganizationId(data.id);
        }
      } catch {
        if (!cancelled) {
          setSlugError('network');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgSlug, organizationId]);

  // Load cart from localStorage
  useEffect(() => {
    if (!organizationId) return;
    try {
      const saved = localStorage.getItem(CART_KEY + organizationId);
      if (saved) setCart(JSON.parse(saved));
    } catch {}
  }, [organizationId]);

  // Save cart to localStorage
  useEffect(() => {
    if (!organizationId) return;
    localStorage.setItem(CART_KEY + organizationId, JSON.stringify(cart));
  }, [cart, organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    const load = async () => {
      setLoading(true);
      const { data: cfg }: any = await supabase
        .from('catalogo_config')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('ativo', true)
        .maybeSingle();

      if (!cfg) {
        setConfig(null);
        setLoading(false);
        return;
      }

      setConfig({
        ativo: cfg.ativo,
        modo_compra: cfg.modo_compra,
        titulo_personalizado: cfg.titulo_personalizado || 'Catálogo',
        descricao: cfg.descricao || '',
        cor_primaria: cfg.cor_primaria || '#16a34a',
        whatsapp_numero: cfg.whatsapp_numero || '',
        logo_url: cfg.logo_url || null,
        rodape_nome: cfg.rodape_nome || '',
        rodape_cnpj: cfg.rodape_cnpj || '',
        rodape_email: cfg.rodape_email || '',
        rodape_endereco: cfg.rodape_endereco || '',
      });

      const { data: prods } = await supabase
        .from('products')
        .select('id, name, category, unit, price_per_unit, image_url, estoque_venda, descricao_catalogo')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('disponivel_catalogo', true)
        .gt('estoque_venda', 0)
        .order('category')
        .order('name') as any;

      setProducts((prods || []) as Product[]);
      setLoading(false);
    };
    load();
  }, [organizationId]);

  const addToCart = useCallback((product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      const maxStock = product.estoque_venda || 999;
      if (existing) {
        if (existing.quantity >= maxStock) return prev;
        return prev.map((i) => (i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, {
        id: product.id, name: product.name, unit: product.unit,
        price_per_unit: product.price_per_unit, quantity: 1, max_stock: maxStock,
      }];
    });
  }, []);

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const newQty = i.quantity + delta;
        if (newQty < 1) return i;
        if (newQty > (i.max_stock || 999)) return i;
        return { ...i, quantity: newQty };
      })
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  };

  const getCartQty = useCallback((productId: string) => {
    return cart.find((i) => i.id === productId)?.quantity || 0;
  }, [cart]);

  const categories = [...new Set(products.map((p) => p.category))].sort();

  const filteredProducts = products.filter((p) => {
    const matchSearch = !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase());
    const matchCategory = !selectedCategory || p.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  if (slugError === 'not_found') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center space-y-2">
          <ShoppingBag className="h-16 w-16 mx-auto text-gray-300" />
          <h2 className="text-2xl font-bold text-gray-700">Cooperativa não encontrada</h2>
          <p className="text-gray-500">Verifique o endereço e tente novamente.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center space-y-2">
          <ShoppingBag className="h-16 w-16 mx-auto text-gray-300" />
          <h2 className="text-2xl font-bold text-gray-700">Catálogo Indisponível</h2>
          <p className="text-gray-500">Este catálogo não está ativo no momento.</p>
        </div>
      </div>
    );
  }

  const cor = config.cor_primaria;
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <CatalogoHeader
        titulo={config.titulo_personalizado}
        descricao={config.descricao}
        corPrimaria={cor}
        cartCount={cartCount}
        onCartClick={() => setCartOpen(true)}
        logoUrl={config.logo_url}
      />

      <main className="container mx-auto px-4 py-6 max-w-6xl">
        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Buscar produtos..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-white border-gray-200"
          />
        </div>

        {/* Category filters */}
        {categories.length > 1 && (
          <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
            <Badge
              variant={selectedCategory === null ? 'default' : 'outline'}
              className="cursor-pointer whitespace-nowrap"
              style={selectedCategory === null ? { backgroundColor: cor, color: 'white' } : {}}
              onClick={() => setSelectedCategory(null)}
            >
              Todos
            </Badge>
            {categories.map((cat) => (
              <Badge
                key={cat}
                variant={selectedCategory === cat ? 'default' : 'outline'}
                className="cursor-pointer whitespace-nowrap"
                style={selectedCategory === cat ? { backgroundColor: cor, color: 'white' } : {}}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </Badge>
            ))}
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="text-center py-16">
            <ShoppingBag className="h-12 w-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">Nenhum produto encontrado</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map((product) => (
              <CatalogoCard
                key={product.id}
                product={product}
                corPrimaria={cor}
                onAdd={addToCart}
                onUpdateQty={updateQty}
                cartQty={getCartQty(product.id)}
              />
            ))}
          </div>
        )}
      </main>

      <CatalogoCarrinho
        open={cartOpen}
        onOpenChange={setCartOpen}
        items={cart}
        onUpdateQty={updateQty}
        onRemove={removeItem}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
        corPrimaria={cor}
      />

      <CatalogoCheckout
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        items={cart}
        corPrimaria={cor}
        modoCompra={config.modo_compra}
        whatsappNumero={config.whatsapp_numero}
        organizationId={organizationId || ''}
        onOrderPlaced={() => {
          setCart([]);
          localStorage.removeItem(CART_KEY + organizationId);
        }}
      />

      {/* Floating cart button */}
      {cartCount > 0 && !cartOpen && !checkoutOpen && (
        <button
          onClick={() => setCartOpen(true)}
          className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg flex items-center justify-center text-white z-50 hover:scale-105 transition-transform"
          style={{ backgroundColor: cor }}
        >
          <ShoppingBag className="h-6 w-6" />
          <span className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center">
            {cartCount}
          </span>
        </button>
      )}

      {/* Footer with organization info */}
      {config && (config.rodape_nome || config.rodape_cnpj || config.rodape_email || config.rodape_endereco) && (
        <footer className="border-t bg-white mt-12">
          <div className="container mx-auto px-4 py-8 max-w-6xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                {config.rodape_nome && <h3 className="font-bold text-lg text-gray-800 mb-2">{config.rodape_nome}</h3>}
                {config.rodape_cnpj && <p className="text-sm text-gray-500">CNPJ: {config.rodape_cnpj}</p>}
                {config.rodape_email && <p className="text-sm text-gray-500">E-mail: {config.rodape_email}</p>}
              </div>
              <div>
                {config.rodape_endereco && (
                  <div>
                    <h4 className="font-semibold text-sm text-gray-700 mb-1">Endereço</h4>
                    <p className="text-sm text-gray-500">{config.rodape_endereco}</p>
                  </div>
                )}
              </div>
            </div>
            {config.rodape_nome && (
              <div className="mt-6 pt-4 border-t text-center">
                <p className="text-xs text-gray-400">© {new Date().getFullYear()} {config.rodape_nome}. Todos os direitos reservados.</p>
              </div>
            )}
          </div>
        </footer>
      )}
    </div>
  );
};

export default CatalogoPublico;
