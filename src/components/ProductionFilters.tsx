
import React from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Filter } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { productKey, formatProductLabel } from '@/utils/productKey';

interface ProductionFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  selectedProduct: string;
  onProductChange: (value: string) => void;
  selectedCommunity: string;
  onCommunityChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  acceptanceDeadlineFilter: string;
  onAcceptanceDeadlineChange: (value: string) => void;
  products: Array<{ name: string; unit?: string }>;
  communities: Array<{ name: string }>;
  categories: Array<{ name: string }>;
}

const ProductionFilters: React.FC<ProductionFiltersProps> = ({
  searchTerm,
  onSearchChange,
  selectedProduct,
  onProductChange,
  selectedCommunity,
  onCommunityChange,
  selectedCategory,
  onCategoryChange,
  acceptanceDeadlineFilter,
  onAcceptanceDeadlineChange,
  products,
  communities,
  categories
}) => {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-2 mb-4">
          <Filter className="h-4 w-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">Filtros de Busca</span>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Busca Geral</label>
            <div className="relative">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 transform -translate-y-1/2" />
              <Input
                placeholder="Buscar por membro..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Produto</label>
            <Select value={selectedProduct} onValueChange={onProductChange}>
              <SelectTrigger>
                <SelectValue placeholder="Todos os produtos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os produtos</SelectItem>
                {products
                  .filter(product => product.name && product.name.trim())
                  .map((product, index) => (
                    <SelectItem key={index} value={productKey(product.name, product.unit)}>
                      {formatProductLabel(product.name, product.unit)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Comunidade</label>
            <Select value={selectedCommunity} onValueChange={onCommunityChange}>
              <SelectTrigger>
                <SelectValue placeholder="Todas as comunidades" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as comunidades</SelectItem>
                {communities.filter(community => community.name && community.name.trim()).map((community, index) => (
                  <SelectItem key={index} value={community.name}>
                    {community.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Categoria</label>
            <Select value={selectedCategory} onValueChange={onCategoryChange}>
              <SelectTrigger>
                <SelectValue placeholder="Todas as categorias" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {categories.filter(category => category.name && category.name.trim()).map((category, index) => (
                  <SelectItem key={index} value={category.name}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Data Limite para Aceite</label>
            <Select value={acceptanceDeadlineFilter} onValueChange={onAcceptanceDeadlineChange}>
              <SelectTrigger>
                <SelectValue placeholder="Todas as datas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as datas</SelectItem>
                <SelectItem value="today">Vence hoje</SelectItem>
                <SelectItem value="week">Próximos 7 dias</SelectItem>
                <SelectItem value="month">Próximos 30 dias</SelectItem>
                <SelectItem value="overdue">Vencidas</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ProductionFilters;
