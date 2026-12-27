import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Package, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FIRMADAS } from '@/lib/vendas';
import { format, startOfDay, endOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import * as XLSX from 'xlsx';

interface ProductConsolidation {
  product_type: string;
  unit: string;
  total_supply: number;
  total_demand: number;
  balance: number;
  status: 'surplus' | 'deficit' | 'balanced';
}

interface ProductConsolidationProps {
  selectedCategory?: string | null;
  dateFrom?: Date;
  dateTo?: Date;
}

const ProductConsolidation: React.FC<ProductConsolidationProps> = ({ selectedCategory, dateFrom, dateTo }) => {
  const [consolidation, setConsolidation] = useState<ProductConsolidation[]>([]);
  const [filteredConsolidation, setFilteredConsolidation] = useState<ProductConsolidation[]>([]);
  const [loading, setLoading] = useState(true);
  const [productCategoryMap, setProductCategoryMap] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    fetchProductCategories().then(() => {
      fetchProductConsolidation();
    });
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (selectedCategory) {
      const filtered = consolidation.filter(item => {
        const itemCategory = getProductCategory(item.product_type, productCategoryMap);
        return itemCategory === selectedCategory;
      });
      setFilteredConsolidation(filtered);
    } else {
      setFilteredConsolidation(consolidation);
    }
  }, [selectedCategory, consolidation, productCategoryMap]);

  // Buscar categorias dos produtos da mesma forma que o Dashboard
  const fetchProductCategories = async () => {
    try {
      const { data: productsData } = await supabase
        .from('products')
        .select('name, category')
        .eq('is_active', true);

      const categoryMap = new Map<string, string>();
      productsData?.forEach(product => {
        if (product.category && product.category.trim()) {
          // Usar categoria exata da tabela products, apenas normalizar espaços (mesma lógica do dashboard)
          const cleanCategory = product.category.trim();
          const normalizedName = product.name.toUpperCase().trim().replace(/\s+/g, ' ');
          categoryMap.set(normalizedName, cleanCategory);
        }
      });
      
      console.log('ProductConsolidation - Category mapping:', Object.fromEntries(categoryMap));
      setProductCategoryMap(categoryMap);
    } catch (error) {
      console.error('Error fetching product categories:', error);
    }
  };

  // Função para categorizar produtos (melhorada para ser mais robusta)
  const getProductCategory = (productType: string, productCategoryMap: Map<string, string>): string => {
    // Normalizar o nome do produto
    const normalizedProduct = productType.toUpperCase().trim().replace(/\s+/g, ' ');
    
    // Tentar encontrar correspondência exata primeiro
    let category = productCategoryMap.get(normalizedProduct);
    if (category) return category;
    
    // Se não encontrar, tentar correspondências parciais para produtos com nomes similares
    for (const [productName, productCategory] of productCategoryMap.entries()) {
      // Verificar se o produto contém palavras-chave similares
      const productWords = normalizedProduct.split(' ');
      const registeredWords = productName.split(' ');
      
      // Se pelo menos 70% das palavras coincidirem, considerar uma correspondência
      const matchingWords = productWords.filter(word => 
        registeredWords.some(regWord => 
          regWord.includes(word) || word.includes(regWord)
        )
      );
      
      if (matchingWords.length >= Math.ceil(productWords.length * 0.7)) {
        console.log(`ProductConsolidation - Partial match: ${normalizedProduct} -> ${productName} (${productCategory})`);
        return productCategory;
      }
    }
    
    // Categorização manual para produtos comuns que podem não estar cadastrados
    const manualCategories: { [key: string]: string } = {
      'ARROZ': 'GRÃOS',
      'FEIJÃO': 'GRÃOS',
      'MILHO': 'GRÃOS',
      'SOJA': 'GRÃOS',
      'MANDIOCA': 'RAÍZES',
      'BANANA': 'FRUTAS',
      'ABOBORA': 'LEGUMES',
      'MELANCIA': 'LEGUMES',
      'PEPINO': 'HORTALIÇAS',
      'TOMATE': 'HORTALIÇAS'
    };
    
    // Verificar se alguma palavra-chave corresponde
    for (const [keyword, cat] of Object.entries(manualCategories)) {
      if (normalizedProduct.includes(keyword)) {
        console.log(`ProductConsolidation - Manual categorization: ${normalizedProduct} -> ${cat}`);
        return cat;
      }
    }
    
    console.log(`ProductConsolidation - No category found for: ${normalizedProduct}`);
    return 'OUTROS';
  };

  const normalizeProductName = (name?: string | null) =>
    (name || '').toUpperCase().trim().replace(/\s+/g, ' ');

  const normalizeUnit = (unit?: string | null) =>
    (unit || '').toLowerCase().trim();

  const fetchProductConsolidation = async () => {
    try {
      setLoading(true);

      // Consolidar dados por produto (chave normalizada)
      const productMap = new Map<string, {
        product_type: string;
        unit: string;
        total_supply: number;
        total_demand: number;
      }>();

      // 1. OFERTA: Buscar produções aceitas (contratos PAA) com filtro de data de aceite
      let acceptedProductionQuery = supabase
        .from('paa_contracts')
        .select(`
          created_at,
          member_production!inner(product_type, quantity, unit)
        `);

      if (dateFrom) {
        acceptedProductionQuery = acceptedProductionQuery.gte('created_at', startOfDay(dateFrom).toISOString());
      }
      if (dateTo) {
        acceptedProductionQuery = acceptedProductionQuery.lte('created_at', endOfDay(dateTo).toISOString());
      }

      const { data: acceptedSupplyData, error: acceptedSupplyError } = await acceptedProductionQuery;
      if (acceptedSupplyError) throw acceptedSupplyError;

      // 2. OFERTA: Buscar produções pendentes disponíveis no período
      let pendingProductionQuery = supabase
        .from('member_production')
        .select('product_type, quantity, unit, production_date, acceptance_deadline')
        .eq('status', 'pending');

      // Para pendentes, considerar aquelas disponíveis para aceite no período
      if (dateFrom || dateTo) {
        if (dateFrom) {
          // Produções que ainda podem ser aceitas no período
          pendingProductionQuery = pendingProductionQuery.or(`acceptance_deadline.gte.${dateFrom.toISOString().split('T')[0]},acceptance_deadline.is.null`);
        }
        if (dateTo) {
          // Produções que já estavam disponíveis no final do período
          pendingProductionQuery = pendingProductionQuery.lte('production_date', dateTo.toISOString().split('T')[0]);
        }
      }

      const { data: pendingSupplyData, error: pendingSupplyError } = await pendingProductionQuery;
      if (pendingSupplyError) throw pendingSupplyError;

      // 3. DEMANDA: Buscar contratos com filtro de data
      let demandQuery = supabase
        .from('contract_products')
        .select(`
          product_type, 
          unit, 
          quantity, 
          used_quantity,
          contracts!inner(created_at, etapa)
        `)
        .in('contracts.etapa', FIRMADAS);

      // Aplicar filtro de data nos contratos
      if (dateFrom || dateTo) {
        let contractFilter = '';
        if (dateFrom && dateTo) {
          contractFilter = `contracts.created_at.gte.${startOfDay(dateFrom).toISOString()},contracts.created_at.lte.${endOfDay(dateTo).toISOString()}`;
        } else if (dateFrom) {
          contractFilter = `contracts.created_at.gte.${startOfDay(dateFrom).toISOString()}`;
        } else if (dateTo) {
          contractFilter = `contracts.created_at.lte.${endOfDay(dateTo).toISOString()}`;
        }
        
        if (contractFilter) {
          demandQuery = demandQuery.or(contractFilter);
        }
      }

      const { data: demandData, error: demandError } = await demandQuery;
      if (demandError) throw demandError;

      // Processar OFERTA - Produções aceitas
      acceptedSupplyData?.forEach(item => {
        const production = item.member_production;
        if (production && production.quantity && production.quantity > 0) {
          const normName = normalizeProductName(production.product_type);
          if (!normName) return;
          const normUnit = normalizeUnit(production.unit);
          const key = `${normName}|${normUnit}`;
          if (!productMap.has(key)) {
            productMap.set(key, {
              product_type: normName,
              unit: normUnit,
              total_supply: 0,
              total_demand: 0
            });
          }
          const current = productMap.get(key)!;
          current.total_supply += Number(production.quantity);
        }
      });

      // Processar OFERTA - Produções pendentes disponíveis
      pendingSupplyData?.forEach(item => {
        if (item.quantity && item.quantity > 0) {
          const normName = normalizeProductName(item.product_type);
          if (!normName) return;
          const normUnit = normalizeUnit(item.unit);
          const key = `${normName}|${normUnit}`;
          if (!productMap.has(key)) {
            productMap.set(key, {
              product_type: normName,
              unit: normUnit,
              total_supply: 0,
              total_demand: 0
            });
          }
          const current = productMap.get(key)!;
          current.total_supply += Number(item.quantity);
        }
      });

      // Processar DEMANDA - usar quantidade restante
      demandData?.forEach(item => {
        const remainingQuantity = Number(item.quantity) - Number(item.used_quantity || 0);
        if (remainingQuantity > 0) {
          const normName = normalizeProductName(item.product_type);
          if (!normName) return;
          const normUnit = normalizeUnit(item.unit);
          const key = `${normName}|${normUnit}`;
          if (!productMap.has(key)) {
            productMap.set(key, {
              product_type: normName,
              unit: normUnit,
              total_supply: 0,
              total_demand: 0
            });
          }
          const current = productMap.get(key)!;
          current.total_demand += remainingQuantity;
        }
      });

      // Converter para array e calcular balanço
      const result: ProductConsolidation[] = Array.from(productMap.values())
        .filter(data => data.product_type && data.product_type.trim() !== '')
        .map(data => {
          const balance = data.total_supply - data.total_demand;
          let status: 'surplus' | 'deficit' | 'balanced' = 'balanced';
          if (balance > 0) status = 'surplus';
          else if (balance < 0) status = 'deficit';

          return {
            product_type: data.product_type,
            unit: data.unit,
            total_supply: data.total_supply,
            total_demand: data.total_demand,
            balance,
            status
          };
        }).filter(item => item.total_supply > 0 || item.total_demand > 0);

      result.sort((a, b) => a.product_type.localeCompare(b.product_type));
      
      console.log('Consolidation with date filter:', {
        dateFrom: dateFrom?.toISOString().split('T')[0],
        dateTo: dateTo?.toISOString().split('T')[0],
        totalProducts: result.length,
        result
      });
      
      setConsolidation(result);
    } catch (error) {
      console.error('Error fetching product consolidation:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string, balance: number) => {
    switch (status) {
      case 'surplus':
        return <Badge className="bg-green-100 text-green-800">Excedente</Badge>;
      case 'deficit':
        return <Badge className="bg-red-100 text-red-800">Déficit</Badge>;
      case 'balanced':
        return <Badge className="bg-blue-100 text-blue-800">Equilibrado</Badge>;
      default:
        return <Badge variant="outline">-</Badge>;
    }
  };

  const exportToXLSX = () => {
    const dataToExport = selectedCategory ? filteredConsolidation : consolidation;
    if (dataToExport.length === 0) return;

    const exportData = dataToExport.map(item => ({
      'Produto': item.product_type,
      'Unidade': item.unit,
      'Oferta': item.total_supply,
      'Demanda': item.total_demand,
      'Saldo': item.balance,
      'Status': item.status === 'surplus' ? 'Excedente' : 
                item.status === 'deficit' ? 'Déficit' : 'Equilibrado'
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Consolidação de Produtos');

    const categoryName = selectedCategory ? `-${selectedCategory.toLowerCase()}` : '';
    const fileName = `consolidacao-produtos${categoryName}-${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Package className="h-5 w-5" />
            <span>Consolidação de Produtos</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={selectedCategory ? 'ring-2 ring-primary bg-primary/5' : ''}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center space-x-2">
          <Package className={`h-5 w-5 ${selectedCategory ? 'text-primary' : ''}`} />
          <span>
            Consolidação de Produtos
            {selectedCategory && (
              <span className="text-sm font-normal text-primary ml-2 bg-primary/10 px-2 py-1 rounded">
                - {selectedCategory}
              </span>
            )}
          </span>
        </CardTitle>
        {(selectedCategory ? filteredConsolidation : consolidation).length > 0 && (
          <Button 
            onClick={exportToXLSX}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <Download className="h-4 w-4" />
            <span>Exportar XLSX</span>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {(selectedCategory || dateFrom || dateTo) && (
          <div className="mb-4 p-3 bg-primary/10 border border-primary/20 rounded-lg space-y-2">
            {selectedCategory && (
              <p className="text-sm text-primary font-medium">
                🎯 <strong>Categoria:</strong> {selectedCategory}
              </p>
            )}
            {(dateFrom || dateTo) && (
              <p className="text-sm text-primary font-medium">
                📅 <strong>Período de aceite:</strong> {
                  dateFrom && dateTo 
                    ? `${format(dateFrom, 'dd/MM/yyyy', { locale: ptBR })} - ${format(dateTo, 'dd/MM/yyyy', { locale: ptBR })}`
                    : dateFrom 
                    ? `A partir de ${format(dateFrom, 'dd/MM/yyyy', { locale: ptBR })}`
                    : `Até ${format(dateTo!, 'dd/MM/yyyy', { locale: ptBR })}`
                }
              </p>
            )}
            <p className="text-xs text-primary/80">
              Mostrando produções disponíveis (aceitas e pendentes) no período selecionado
            </p>
          </div>
        )}
        
        {(selectedCategory ? filteredConsolidation : consolidation).length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead className="text-right">Oferta</TableHead>
                <TableHead className="text-right">Demanda</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(selectedCategory ? filteredConsolidation : consolidation).map((item, index) => (
                <TableRow key={index} className={selectedCategory ? 'bg-primary/5' : ''}>
                  <TableCell className="font-medium">{item.product_type}</TableCell>
                  <TableCell>{item.unit}</TableCell>
                  <TableCell className="text-right">{item.total_supply.toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="text-right">{item.total_demand.toLocaleString('pt-BR')}</TableCell>
                  <TableCell className={`text-right font-medium ${
                    item.balance > 0 ? 'text-green-600' : 
                    item.balance < 0 ? 'text-red-600' : 'text-blue-600'
                  }`}>
                    {item.balance > 0 ? '+' : ''}{item.balance.toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell>{getStatusBadge(item.status, item.balance)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            {selectedCategory 
              ? (
                <div className="space-y-2">
                  <Package className="h-12 w-12 mx-auto text-muted-foreground/50" />
                  <p className="font-medium">Nenhum produto encontrado na categoria "{selectedCategory}"</p>
                  <p className="text-sm">Esta categoria pode não ter produtos com oferta ou demanda ativa</p>
                </div>
              )
              : (
                <div className="space-y-2">
                  <Package className="h-12 w-12 mx-auto text-muted-foreground/50" />
                  <p>Nenhum produto encontrado</p>
                </div>
              )
            }
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ProductConsolidation;