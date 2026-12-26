import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Users, Package, TrendingUp, Calendar as CalendarIcon, AlertCircle, Clock, Filter, X } from 'lucide-react';
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';

import ExportButtons from '@/components/ExportButtons';
import ProductConsolidation from '@/components/dashboard/ProductConsolidation';
import ProductMetricsCards from '@/components/dashboard/ProductMetricsCards';

const Index = () => {
  const { organizationId, loading: orgLoading, hasOrganization } = useOrganizationQuery();
  const [stats, setStats] = useState({
    totalMembers: 0,
    activeMembers: 0,
    totalProductions: 0,
    thisMonthProductions: 0
  });
  const [pendingProductions, setPendingProductions] = useState<any[]>([]);
  const [categoryStats, setCategoryStats] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  
  // Estados para filtro de data
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();
  const [showDateFilter, setShowDateFilter] = useState(false);

  useEffect(() => {
    if (organizationId) {
      fetchStats();
      fetchPendingProductions();
      fetchCategoryStats();
    }
  }, [dateFrom, dateTo, organizationId]);

  const fetchStats = async () => {
    if (!organizationId) return;
    
    try {
      // Buscar total de membros
      const { count: totalMembers } = await supabase
        .from('members')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      // Buscar membros ativos
      const { count: activeMembers } = await supabase
        .from('members')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('status', 'active');

      // Buscar total de produções
      const { count: totalProductions } = await supabase
        .from('member_production')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      // Buscar produções deste mês
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const { count: thisMonthProductions } = await supabase
        .from('member_production')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .gte('production_date', startOfMonth.toISOString().split('T')[0]);

      setStats({
        totalMembers: totalMembers || 0,
        activeMembers: activeMembers || 0,
        totalProductions: totalProductions || 0,
        thisMonthProductions: thisMonthProductions || 0
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchCategoryStats = async () => {
    if (!organizationId) return;
    
    try {
      // Buscar produtos com suas categorias para mapear produto -> categoria
      const { data: productsData, error: productsError } = await supabase
        .from('products')
        .select('name, category')
        .eq('organization_id', organizationId)
        .eq('is_active', true);

      if (productsError) throw productsError;

      // Criar mapeamento de produto para categoria usando exatamente as categorias da tabela products
      const productCategoryMap = new Map<string, string>();
      productsData?.forEach(product => {
        if (product.category && product.category.trim()) {
          // Usar categoria exata da tabela products, apenas normalizar espaços
          const cleanCategory = product.category.trim();
          productCategoryMap.set(product.name.toUpperCase().trim(), cleanCategory);
        }
      });

      console.log('Product category mapping:', Object.fromEntries(productCategoryMap));

      // Consolidar por categoria de produto
      const categoryMap = new Map<string, { 
        totalProduction: number, 
        totalStock: number, 
        totalQuantity: number 
      }>();

      // Função para obter categoria do produto
      const getProductCategory = (productType: string): string => {
        const normalizedProduct = productType.toUpperCase().trim();
        const category = productCategoryMap.get(normalizedProduct);
        
        if (category) {
          return category;
        }
        
        // Se não encontrar mapeamento direto, retornar "OUTROS"
        return 'OUTROS';
      };

      // 1. Buscar produções aceitas (contratos PAA) com filtro de data de aceite
      let acceptedProductionQuery = supabase
        .from('paa_contracts')
        .select(`
          created_at,
          member_production!inner(product_type, quantity, unit)
        `);

      // Aplicar filtro de data de aceite (created_at do contrato PAA)
      if (dateFrom) {
        acceptedProductionQuery = acceptedProductionQuery.gte('created_at', startOfDay(dateFrom).toISOString());
      }
      if (dateTo) {
        acceptedProductionQuery = acceptedProductionQuery.lte('created_at', endOfDay(dateTo).toISOString());
      }

      const { data: acceptedData, error: acceptedError } = await acceptedProductionQuery;
      if (acceptedError) throw acceptedError;

      // 2. Buscar produções pendentes que estão disponíveis para aceite no período
      let pendingProductionQuery = supabase
        .from('member_production')
        .select('product_type, quantity, unit, production_date, created_at, acceptance_deadline')
        .eq('status', 'pending');

      // Para pendentes, considerar aquelas que estão disponíveis para aceite no período
      // Usar a data de produção ou data limite de aceite como referência
      if (dateFrom || dateTo) {
        // Se há filtro de data, considerar apenas produções que poderiam ser aceitas no período
        if (dateFrom) {
          // Produções que ainda podem ser aceitas (sem deadline vencido no início do período)
          pendingProductionQuery = pendingProductionQuery.or(`acceptance_deadline.gte.${dateFrom.toISOString().split('T')[0]},acceptance_deadline.is.null`);
        }
        if (dateTo) {
          // Produções que já estavam disponíveis no final do período
          pendingProductionQuery = pendingProductionQuery.lte('production_date', dateTo.toISOString().split('T')[0]);
        }
      }

      const { data: pendingData, error: pendingError } = await pendingProductionQuery;
      if (pendingError) throw pendingError;

      // 3. Buscar estoque (sem filtro de data específico por enquanto)
      const { data: stockData, error: stockError } = await supabase
        .from('stock_items')
        .select('product_type, quantity, unit')
        .eq('status', 'available');

      if (stockError) throw stockError;

      // Processar produções aceitas (contratos PAA) - consideradas como "em produção"
      acceptedData?.forEach(item => {
        const production = item.member_production;
        if (production && production.quantity && production.quantity > 0) {
          const category = getProductCategory(production.product_type);
          if (!categoryMap.has(category)) {
            categoryMap.set(category, { 
              totalProduction: 0, 
              totalStock: 0, 
              totalQuantity: 0 
            });
          }
          const current = categoryMap.get(category)!;
          current.totalProduction += Number(production.quantity);
          current.totalQuantity += Number(production.quantity);
          console.log(`Accepted production: ${production.product_type} = ${production.quantity} ${production.unit} (accepted on ${item.created_at})`);
        }
      });

      // Processar produções pendentes disponíveis no período
      pendingData?.forEach(item => {
        if (item.quantity && item.quantity > 0) {
          const category = getProductCategory(item.product_type);
          if (!categoryMap.has(category)) {
            categoryMap.set(category, { 
              totalProduction: 0, 
              totalStock: 0, 
              totalQuantity: 0 
            });
          }
          const current = categoryMap.get(category)!;
          current.totalProduction += Number(item.quantity);
          current.totalQuantity += Number(item.quantity);
          console.log(`Pending production: ${item.product_type} = ${item.quantity} ${item.unit} (produced on ${item.production_date})`);
        }
      });

      // Processar estoque disponível
      stockData?.forEach(item => {
        if (item.quantity && item.quantity > 0) {
          const category = getProductCategory(item.product_type);
          if (!categoryMap.has(category)) {
            categoryMap.set(category, { 
              totalProduction: 0, 
              totalStock: 0, 
              totalQuantity: 0 
            });
          }
          const current = categoryMap.get(category)!;
          current.totalStock += Number(item.quantity);
          current.totalQuantity += Number(item.quantity);
        }
      });

      // Converter para array e ordenar por quantidade total
      const categories = Array.from(categoryMap.entries()).map(([category, data]) => ({
        category,
        totalProduction: data.totalProduction,
        totalStock: data.totalStock,
        totalQuantity: data.totalQuantity
      })).filter(cat => cat.totalQuantity > 0);

      categories.sort((a, b) => b.totalQuantity - a.totalQuantity);
      
      console.log('Category stats with date filter:', {
        dateFrom: dateFrom?.toISOString().split('T')[0],
        dateTo: dateTo?.toISOString().split('T')[0],
        categories
      });
      setCategoryStats(categories);
    } catch (error) {
      console.error('Error fetching category stats:', error);
      setCategoryStats([]);
    }
  };

  const fetchPendingProductions = async () => {
    if (!organizationId) return;
    
    try {
      const { data, error } = await supabase
        .from('member_production')
        .select(`
          *,
          members(name, phone, whatsapp)
        `)
        .eq('organization_id', organizationId)
        .eq('status', 'pending')
        .order('production_date', { ascending: true })
        .limit(10);

      if (error) throw error;
      setPendingProductions(data || []);
    } catch (error) {
      console.error('Error fetching pending productions:', error);
    }
  };

  const clearDateFilter = () => {
    setDateFrom(undefined);
    setDateTo(undefined);
  };

  const getDateFilterText = () => {
    if (dateFrom && dateTo) {
      return `${format(dateFrom, 'dd/MM/yyyy', { locale: ptBR })} - ${format(dateTo, 'dd/MM/yyyy', { locale: ptBR })}`;
    }
    if (dateFrom) {
      return `A partir de ${format(dateFrom, 'dd/MM/yyyy', { locale: ptBR })}`;
    }
    if (dateTo) {
      return `Até ${format(dateTo, 'dd/MM/yyyy', { locale: ptBR })}`;
    }
    return 'Selecionar período';
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Sistema de Gestão da Cooperativa</h1>
          <p className="text-gray-600 mt-2">Painel de controle e visão geral das atividades</p>
        </div>
          <div className="flex space-x-2">
            {/* Filtro de Data */}
            <Popover open={showDateFilter} onOpenChange={setShowDateFilter}>
              <PopoverTrigger asChild>
                <Button 
                  variant="outline" 
                  className={cn(
                    "flex items-center space-x-2",
                    (dateFrom || dateTo) && "bg-primary/10 border-primary"
                  )}
                >
                  <Filter className="h-4 w-4" />
                  <span>{getDateFilterText()}</span>
                  <CalendarIcon className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 z-50" align="end" side="bottom" sideOffset={5}>
                <div className="p-4 space-y-4 min-w-[300px] max-w-[400px]">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Data de Aceite - Início</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !dateFrom && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {dateFrom ? format(dateFrom, "dd/MM/yyyy", { locale: ptBR }) : "Selecione a data"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0 z-[70]" align="center" side="bottom" sideOffset={2} avoidCollisions={true}>
                        <Calendar
                          mode="single"
                          selected={dateFrom}
                          onSelect={setDateFrom}
                          initialFocus
                          defaultMonth={dateFrom || new Date()}
                          className="p-3 pointer-events-auto"
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Data de Aceite - Fim</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !dateTo && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {dateTo ? format(dateTo, "dd/MM/yyyy", { locale: ptBR }) : "Selecione a data"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0 z-[70]" align="center" side="bottom" sideOffset={2} avoidCollisions={true}>
                        <Calendar
                          mode="single"
                          selected={dateTo}
                          onSelect={setDateTo}
                          initialFocus
                          defaultMonth={dateTo || new Date()}
                          className="p-3 pointer-events-auto"
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  
                  <div className="flex space-x-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={clearDateFilter}
                      className="flex-1"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Limpar
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={() => setShowDateFilter(false)}
                      className="flex-1"
                    >
                      Aplicar
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            
            <ExportButtons
              data={[
                { nome: 'Total de Membros', valor: stats.totalMembers },
                { nome: 'Membros Ativos', valor: stats.activeMembers },
                { nome: 'Total de Produções', valor: stats.totalProductions },
                { nome: 'Produções Este Mês', valor: stats.thisMonthProductions }
              ]}
              exportOptions={{
                title: 'Relatório Dashboard - Sistema da Cooperativa',
                filename: 'dashboard-cooperativa',
                columns: [
                  { header: 'Métrica', dataKey: 'nome' },
                  { header: 'Valor', dataKey: 'valor' }
                ]
              }}
            />
          </div>
        </div>

        {/* Indicador de filtro ativo */}
        {(dateFrom || dateTo) && (
          <div className="flex items-center justify-between bg-primary/10 border border-primary/20 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <Filter className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">
                Filtro ativo: {getDateFilterText()}
              </span>
            </div>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={clearDateFilter}
              className="text-primary hover:text-primary/80"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Membros</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalMembers}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Membros Ativos</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.activeMembers}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Produções</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalProductions}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Produções Este Mês</CardTitle>
              <CalendarIcon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.thisMonthProductions}</div>
            </CardContent>
          </Card>
        </div>

        {/* Card de Total de Produtos */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Produtos (kg)</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {categoryStats.reduce((total, cat) => total + cat.totalQuantity, 0).toLocaleString('pt-BR')} kg
              </div>
              <p className="text-xs text-muted-foreground">produção + estoque</p>
            </CardContent>
          </Card>
          
          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Produção Pendente</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {categoryStats.reduce((total, cat) => total + cat.totalProduction, 0).toLocaleString('pt-BR')} kg
              </div>
              <p className="text-xs text-muted-foreground">aguardando processamento</p>
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total em Estoque</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {categoryStats.reduce((total, cat) => total + cat.totalStock, 0).toLocaleString('pt-BR')} kg
              </div>
              <p className="text-xs text-muted-foreground">disponível para venda</p>
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Categorias Ativas</CardTitle>
              <AlertCircle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{categoryStats.length}</div>
              <p className="text-xs text-muted-foreground">categorias com produtos</p>
            </CardContent>
          </Card>
        </div>

        {/* Cards de Categorias de Produtos */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Produtos por Categoria (kg)</h2>
            {selectedCategory && (
              <button
                onClick={() => setSelectedCategory(null)}
                className="text-sm text-blue-600 hover:text-blue-800 underline"
              >
                Limpar filtro
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {categoryStats.slice(0, 8).map((category, index) => (
              <Card 
                key={category.category}
                className={`cursor-pointer transition-all hover:shadow-md ${
                  selectedCategory === category.category 
                    ? 'ring-2 ring-primary bg-primary/5' 
                    : 'hover:bg-gray-50'
                }`}
                onClick={() => setSelectedCategory(
                  selectedCategory === category.category ? null : category.category
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{category.category}</CardTitle>
                  <Package className={`h-4 w-4 ${
                    selectedCategory === category.category 
                      ? 'text-primary' 
                      : 'text-muted-foreground'
                  }`} />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {category.totalQuantity.toLocaleString('pt-BR')} kg
                  </div>
                  <div className="text-xs text-muted-foreground space-y-1">
                    <div>Produção: {category.totalProduction.toLocaleString('pt-BR')} kg</div>
                    <div>Estoque: {category.totalStock.toLocaleString('pt-BR')} kg</div>
                  </div>
                  {selectedCategory === category.category && (
                    <div className="mt-2 text-xs font-medium text-primary">
                      ← Categoria selecionada
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          {categoryStats.length === 0 && (
            <Card>
              <CardContent className="text-center py-8">
                <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">Nenhum produto encontrado</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Cards Interativos de Métricas */}
        <ProductMetricsCards />

        {/* Consolidação de Produtos */}
        <ProductConsolidation 
          selectedCategory={selectedCategory} 
          dateFrom={dateFrom}
          dateTo={dateTo}
        />

      </div>
  );
};

export default Index;
