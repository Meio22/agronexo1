import React from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Search, Calendar, User, Package, X } from 'lucide-react';

interface MarketplaceFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  filterProduct: string;
  onFilterProductChange: (value: string) => void;
  filterRegion: string;
  onFilterRegionChange: (value: string) => void;
  filterProducer: string;
  onFilterProducerChange: (value: string) => void;
  productionDateFrom: string;
  onProductionDateFromChange: (value: string) => void;
  productionDateTo: string;
  onProductionDateToChange: (value: string) => void;
  acceptanceDateFrom: string;
  onAcceptanceDateFromChange: (value: string) => void;
  acceptanceDateTo: string;
  onAcceptanceDateToChange: (value: string) => void;
  productTypes: string[];
  producers: string[];
  onClearFilters: () => void;
}

const MarketplaceFilters: React.FC<MarketplaceFiltersProps> = ({
  searchTerm,
  onSearchChange,
  filterProduct,
  onFilterProductChange,
  filterRegion,
  onFilterRegionChange,
  filterProducer,
  onFilterProducerChange,
  productionDateFrom,
  onProductionDateFromChange,
  productionDateTo,
  onProductionDateToChange,
  acceptanceDateFrom,
  onAcceptanceDateFromChange,
  acceptanceDateTo,
  onAcceptanceDateToChange,
  productTypes,
  producers,
  onClearFilters
}) => {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Filtros de Busca
          </CardTitle>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={onClearFilters}
            className="flex items-center gap-2"
          >
            <X className="h-4 w-4" />
            Limpar Filtros
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search and basic filters */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por produto ou produtor..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-8"
            />
          </div>
          
          <Select value={filterProduct} onValueChange={onFilterProductChange}>
            <SelectTrigger>
              <Package className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Todos os produtos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os produtos</SelectItem>
              {productTypes.filter(type => type && type.trim()).map(type => (
                <SelectItem key={type} value={type}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filterProducer} onValueChange={onFilterProducerChange}>
            <SelectTrigger>
              <User className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Todos os produtores" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os produtores</SelectItem>
              {producers.filter(producer => producer && producer.trim()).map(producer => (
                <SelectItem key={producer} value={producer}>{producer}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            placeholder="Filtrar por região..."
            value={filterRegion}
            onChange={(e) => onFilterRegionChange(e.target.value)}
          />
        </div>

        {/* Date filters */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Calendar className="h-4 w-4" />
              Data de Produção
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <label className="text-xs text-muted-foreground">De:</label>
                <Input
                  type="date"
                  value={productionDateFrom}
                  onChange={(e) => onProductionDateFromChange(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Até:</label>
                <Input
                  type="date"
                  value={productionDateTo}
                  onChange={(e) => onProductionDateToChange(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Calendar className="h-4 w-4" />
              Data de Aceite
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <label className="text-xs text-muted-foreground">De:</label>
                <Input
                  type="date"
                  value={acceptanceDateFrom}
                  onChange={(e) => onAcceptanceDateFromChange(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Até:</label>
                <Input
                  type="date"
                  value={acceptanceDateTo}
                  onChange={(e) => onAcceptanceDateToChange(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

      </CardContent>
    </Card>
  );
};

export default MarketplaceFilters;