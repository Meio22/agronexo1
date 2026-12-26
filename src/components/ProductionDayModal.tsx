import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatDateBR, formatCurrencyBR, formatNumberBR } from '@/utils/dateUtils';
import { ProductionCalendarItem } from '@/hooks/useProductionCalendar';
import { Package, User, MapPin, Calendar, Star, FileText } from 'lucide-react';

interface ProductionDayModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: Date;
  productions: ProductionCalendarItem[];
}

const ProductionDayModal = ({ open, onOpenChange, date, productions }: ProductionDayModalProps) => {
  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'pending':
        return 'default';
      case 'accepted':
        return 'secondary';
      case 'rejected':
        return 'destructive';
      case 'delivered':
        return 'outline';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Pendente';
      case 'accepted':
        return 'Aceito';
      case 'rejected':
        return 'Rejeitado';
      case 'delivered':
        return 'Entregue';
      default:
        return status;
    }
  };

  const totalQuantity = productions.reduce((sum, prod) => sum + prod.quantity, 0);
  const uniqueProducts = [...new Set(productions.map(p => p.product_type))];
  const uniqueMembers = [...new Set(productions.map(p => p.member_name))];

  // Verificar se é um mês ou dia específico baseado na quantidade de produções e datas
  const productionDates = [...new Set(productions.map(p => p.production_date))];
  const isMonthView = productionDates.length > 1;
  
  // Agrupar por data se for visão mensal
  const productionsByDate = isMonthView 
    ? productions.reduce((acc, production) => {
        const date = production.production_date;
        if (!acc[date]) {
          acc[date] = [];
        }
        acc[date].push(production);
        return acc;
      }, {} as Record<string, ProductionCalendarItem[]>)
    : {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>
            {isMonthView 
              ? `Produções de ${format(date, 'MMMM yyyy', { locale: ptBR })}`
              : `Produções de ${format(date, 'dd/MM/yyyy', { locale: ptBR })}`
            }
          </DialogTitle>
          <DialogDescription>
            {productions.length} produção(ões) registrada(s) {isMonthView ? 'neste mês' : 'nesta data'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Resumo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Total de Quantidade
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatNumberBR(totalQuantity)} kg
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Produtores
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {uniqueMembers.length}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Tipos de Produto
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {uniqueProducts.length}
                </div>
              </CardContent>
            </Card>
          </div>

          <Separator />

          {/* Lista de produções */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Detalhes das Produções</h3>
            
            {isMonthView ? (
              // Visão mensal - agrupar por data
              Object.entries(productionsByDate)
                .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
                .map(([date, dailyProductions]) => (
                  <div key={date} className="space-y-3">
                    <div className="flex items-center gap-2 pt-4">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <h4 className="font-semibold">
                        {format(new Date(date), "d 'de' MMMM", { locale: ptBR })}
                      </h4>
                      <Badge variant="secondary">
                        {dailyProductions.length} produções
                      </Badge>
                    </div>
                    
                    {dailyProductions.map((production) => (
                      <Card key={production.id} className="relative ml-6 border-l-2 border-l-primary/30">
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <CardTitle className="text-base">
                                {production.product_type}
                              </CardTitle>
                              <CardDescription className="flex items-center gap-4 mt-1">
                                <span className="flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  {production.member_name}
                                </span>
                                {production.community_name && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="h-3 w-3" />
                                    {production.community_name}
                                  </span>
                                )}
                              </CardDescription>
                            </div>
                            <Badge variant={getStatusBadgeVariant(production.status)}>
                              {getStatusLabel(production.status)}
                            </Badge>
                          </div>
                        </CardHeader>
                        
                        <CardContent className="space-y-3">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                            <div>
                              <span className="text-muted-foreground">Quantidade:</span>
                              <div className="font-medium">
                                {formatNumberBR(production.quantity)} {production.unit}
                              </div>
                            </div>
                            
                            <div>
                              <span className="text-muted-foreground">Qualidade:</span>
                              <div className="font-medium flex items-center gap-1">
                                <Star className="h-3 w-3 text-yellow-500" />
                                {production.quality_grade}
                              </div>
                            </div>
                            
                            {production.member_city && (
                              <div>
                                <span className="text-muted-foreground">Cidade:</span>
                                <div className="font-medium">{production.member_city}</div>
                              </div>
                            )}
                            
                            {production.acceptance_deadline && (
                              <div>
                                <span className="text-muted-foreground">Prazo de Aceite:</span>
                                <div className="font-medium">
                                  {formatDateBR(production.acceptance_deadline)}
                                </div>
                              </div>
                            )}
                          </div>
                          
                          {production.notes && (
                            <div className="pt-2 border-t">
                              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                                <FileText className="h-3 w-3" />
                                Observações:
                              </span>
                              <div className="text-sm mt-1 p-2 bg-muted/50 rounded">
                                {production.notes}
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                    <Separator className="my-4" />
                  </div>
                ))
            ) : (
              // Visão diária - listar produções normalmente
              productions.map((production, index) => (
                <Card key={production.id} className="relative">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base">
                          {production.product_type}
                        </CardTitle>
                        <CardDescription className="flex items-center gap-4 mt-1">
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" />
                            {production.member_name}
                          </span>
                          {production.community_name && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {production.community_name}
                            </span>
                          )}
                        </CardDescription>
                      </div>
                      <Badge variant={getStatusBadgeVariant(production.status)}>
                        {getStatusLabel(production.status)}
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Quantidade:</span>
                        <div className="font-medium">
                          {formatNumberBR(production.quantity)} {production.unit}
                        </div>
                      </div>
                      
                      <div>
                        <span className="text-muted-foreground">Qualidade:</span>
                        <div className="font-medium flex items-center gap-1">
                          <Star className="h-3 w-3 text-yellow-500" />
                          {production.quality_grade}
                        </div>
                      </div>
                      
                      {production.member_city && (
                        <div>
                          <span className="text-muted-foreground">Cidade:</span>
                          <div className="font-medium">{production.member_city}</div>
                        </div>
                      )}
                      
                      {production.acceptance_deadline && (
                        <div>
                          <span className="text-muted-foreground">Prazo de Aceite:</span>
                          <div className="font-medium">
                            {formatDateBR(production.acceptance_deadline)}
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {production.notes && (
                      <div className="pt-2 border-t">
                        <span className="text-muted-foreground flex items-center gap-1 text-sm">
                          <FileText className="h-3 w-3" />
                          Observações:
                        </span>
                        <div className="text-sm mt-1 p-2 bg-muted/50 rounded">
                          {production.notes}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProductionDayModal;