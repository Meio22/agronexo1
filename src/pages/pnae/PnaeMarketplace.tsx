import { invokePnae } from '@/lib/pnaeDb';
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Package, MapPin, Users, Calendar, Leaf, Building2, X, Filter, BarChart3, Layers } from 'lucide-react';
import { formatDateBR } from '@/utils/dateUtils';

interface ConsolidatedProduct {
  product_type: string;
  total_quantity: number;
  unit: string;
  min_date: string;
  max_date: string;
  is_organic: boolean;
  producer_count: number;
  category: string | null;
  image_url: string | null;
}

interface CooperativaWithProducts {
  id: string;
  organization_id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  produtos: ConsolidatedProduct[];
}

const PnaeMarketplace = () => {
  const { pnaeUser } = usePnaeAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCidade, setFilterCidade] = useState('');
  const [filterCooperativa, setFilterCooperativa] = useState('');
  const [filterCategoria, setFilterCategoria] = useState('');

  const isPrefeitura = pnaeUser?.tipo === 'prefeitura';

  const { data, isLoading } = useQuery({
    queryKey: ['pnae-marketplace', filterCidade, pnaeUser?.prefeitura_id],
    queryFn: async () => {
      const { data, error } = await invokePnae('pnae-marketplace', {
        body: {
          filterCidade: filterCidade || undefined,
          prefeitura_id: isPrefeitura ? pnaeUser?.prefeitura_id : undefined,
        },
      });
      if (error) throw error;
      return data as { cooperativas: CooperativaWithProducts[] };
    },
  });

  const cooperativas = data?.cooperativas || [];

  const coopOptions = useMemo(() =>
    cooperativas.map(c => ({ id: c.id, nome: c.nome })),
    [cooperativas]
  );

  const categoryOptions = useMemo(() =>
    [...new Set(cooperativas.flatMap(c => c.produtos.map(p => p.category)).filter(Boolean))] as string[],
    [cooperativas]
  );

  const filtered = useMemo(() => {
    let result = cooperativas;

    if (filterCooperativa) {
      result = result.filter(c => c.id === filterCooperativa);
    }

    if (searchTerm) {
      result = result
        .map(c => ({
          ...c,
          produtos: c.produtos.filter(p =>
            p.product_type.toLowerCase().includes(searchTerm.toLowerCase())
          ),
        }))
        .filter(c => c.produtos.length > 0);
    }

    if (filterCategoria) {
      result = result
        .map(c => ({
          ...c,
          produtos: c.produtos.filter(p =>
            filterCategoria === 'Sem categoria' ? !p.category : p.category === filterCategoria
          ),
        }))
        .filter(c => c.produtos.length > 0);
    }

    return result;
  }, [cooperativas, filterCooperativa, searchTerm, filterCategoria]);

  // Dashboard aggregations
  const stats = useMemo(() => {
    const allProducts = filtered.flatMap(c => c.produtos);
    const totalProducts = allProducts.length;
    const totalQuantity = allProducts.reduce((sum, p) => sum + p.total_quantity, 0);
    const totalProducers = allProducts.reduce((sum, p) => sum + p.producer_count, 0);
    const totalCoops = filtered.length;

    const byCategory: Record<string, { count: number; quantity: number }> = {};
    allProducts.forEach(p => {
      const cat = p.category || 'Sem categoria';
      if (!byCategory[cat]) byCategory[cat] = { count: 0, quantity: 0 };
      byCategory[cat].count++;
      byCategory[cat].quantity += p.total_quantity;
    });

    const byCoop: Record<string, { count: number; quantity: number }> = {};
    filtered.forEach(c => {
      byCoop[c.nome] = {
        count: c.produtos.length,
        quantity: c.produtos.reduce((s, p) => s + p.total_quantity, 0),
      };
    });

    return { totalProducts, totalQuantity, totalProducers, totalCoops, byCategory, byCoop };
  }, [filtered]);

  const hasActiveFilters = searchTerm || filterCidade || filterCooperativa || filterCategoria;

  const clearFilters = () => {
    setSearchTerm('');
    setFilterCidade('');
    setFilterCooperativa('');
    setFilterCategoria('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Catálogo de Produtos</h1>
        <p className="text-muted-foreground">
          Produtos disponíveis das cooperativas homologadas
        </p>
      </div>

      {/* Dashboard Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 border-primary/20 bg-primary/5 shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-default">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15">
                <Package className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Produtos</p>
                <p className="text-2xl sm:text-3xl font-bold">{stats.totalProducts}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-2 border-primary/20 bg-primary/5 shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-default">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15">
                <BarChart3 className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Qtd Total</p>
                <p className="text-2xl sm:text-3xl font-bold">{stats.totalQuantity.toLocaleString('pt-BR')}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-2 border-primary/20 bg-primary/5 shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-default">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15">
                <Users className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Produtores</p>
                <p className="text-2xl sm:text-3xl font-bold">{stats.totalProducers}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-2 border-primary/20 bg-primary/5 shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-default">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Cooperativas</p>
                <p className="text-2xl sm:text-3xl font-bold">{stats.totalCoops}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4" />
              Filtros
            </CardTitle>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters} className="flex items-center gap-1.5">
                <X className="h-3.5 w-3.5" />
                Limpar Filtros
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por produto..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <div className="relative">
              <MapPin className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filtrar por cidade..."
                value={filterCidade}
                onChange={(e) => setFilterCidade(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={filterCooperativa} onValueChange={(v) => setFilterCooperativa(v === 'all' ? '' : v)}>
              <SelectTrigger>
                <Building2 className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Todas as cooperativas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as cooperativas</SelectItem>
                {coopOptions.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterCategoria} onValueChange={(v) => setFilterCategoria(v === 'all' ? '' : v)}>
              <SelectTrigger>
                <Package className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Todas as categorias" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {categoryOptions.map(cat => (
                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Breakdown by Category & Cooperative */}
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4" />
              Por Categoria
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(stats.byCategory).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum dado</p>
            ) : (
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
                {Object.entries(stats.byCategory).map(([cat, data]) => (
                  <button
                    key={cat}
                    onClick={() => setFilterCategoria(prev => prev === cat ? '' : cat)}
                    className={`rounded-lg border p-3 space-y-1 text-left transition-all hover:shadow-md active:scale-[0.97] cursor-pointer ${
                      filterCategoria === cat
                        ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                        : 'bg-muted/30 hover:bg-muted/50'
                    }`}
                  >
                    <p className="text-sm font-semibold truncate" title={cat}>{cat}</p>
                    <p className="text-xs text-muted-foreground">{data.count} produto{data.count !== 1 ? 's' : ''}</p>
                    <p className="text-lg font-bold text-primary">{data.quantity.toLocaleString('pt-BR')}</p>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" />
              Por Cooperativa
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(stats.byCoop).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum dado</p>
            ) : (
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
                {Object.entries(stats.byCoop).map(([name, data]) => {
                  const coopId = filtered.find(c => c.nome === name)?.id || cooperativas.find(c => c.nome === name)?.id || '';
                  const isActive = filterCooperativa === coopId;
                  return (
                    <button
                      key={name}
                      onClick={() => setFilterCooperativa(prev => prev === coopId ? '' : coopId)}
                      className={`rounded-lg border p-3 space-y-1 text-left transition-all hover:shadow-md active:scale-[0.97] cursor-pointer ${
                        isActive
                          ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                          : 'bg-muted/30 hover:bg-muted/50'
                      }`}
                    >
                      <p className="text-sm font-semibold truncate" title={name}>{name}</p>
                      <p className="text-xs text-muted-foreground">{data.count} produto{data.count !== 1 ? 's' : ''}</p>
                      <p className="text-lg font-bold text-primary">{data.quantity.toLocaleString('pt-BR')}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">Nenhum produto disponível</h3>
            <p className="text-muted-foreground mt-1">
              Não há cooperativas homologadas com produções cadastradas no momento.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {filtered.map((coop) => (
            <Card key={coop.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{coop.nome}</CardTitle>
                      {(coop.cidade || coop.estado) && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {[coop.cidade, coop.estado].filter(Boolean).join(' - ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge variant="outline">
                    {coop.produtos.length} produto{coop.produtos.length !== 1 ? 's' : ''}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                  {coop.produtos.map((prod, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border bg-card overflow-hidden"
                    >
                      {prod.image_url ? (
                        <div className="aspect-[4/3] w-full overflow-hidden bg-muted">
                          <img
                            src={prod.image_url}
                            alt={prod.product_type}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div className="aspect-[4/3] w-full flex items-center justify-center bg-muted/50">
                          <Package className="h-12 w-12 text-muted-foreground/40" />
                        </div>
                      )}
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold">{prod.product_type}</h4>
                            {prod.category && (
                              <span className="text-xs text-muted-foreground">{prod.category}</span>
                            )}
                          </div>
                          {prod.is_organic && (
                            <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 text-xs">
                              <Leaf className="h-3 w-3 mr-1" />
                              Orgânico
                            </Badge>
                          )}
                        </div>
                        <div className="text-2xl font-bold text-primary">
                          {prod.total_quantity.toLocaleString('pt-BR')}{' '}
                          <span className="text-sm font-normal text-muted-foreground">
                            {prod.unit}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDateBR(prod.min_date)}
                          {prod.min_date !== prod.max_date && (
                            <> a {formatDateBR(prod.max_date)}</>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Users className="h-3.5 w-3.5" />
                          {prod.producer_count} produtor{prod.producer_count !== 1 ? 'es' : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default PnaeMarketplace;
