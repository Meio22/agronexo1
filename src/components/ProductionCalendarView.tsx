import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronLeft, ChevronRight, Calendar, Users, Package, BarChart3 } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { LoadError } from '@/components/ui/LoadError';
import { useProductionCalendar } from '@/hooks/useProductionCalendar';
import { useIsMobile } from '@/hooks/use-mobile';
import ProductionDayModal from '@/components/ProductionDayModal';

const ProductionCalendarView = () => {
  // Year-based calendar view component
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<string | undefined>();
  const [showMonthModal, setShowMonthModal] = useState(false);
  const isMobile = useIsMobile();
  
  const {
    loading,
    failed,
    refetch,
    yearMetrics,
    hasProductionsOnMonth,
    getProductionCountForMonth,
    getProductionsForMonth,
    getStatusCountsForMonth,
    getProductTypesForMonth
  } = useProductionCalendar(currentYear);

  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const handlePreviousYear = () => {
    setCurrentYear(currentYear - 1);
  };

  const handleNextYear = () => {
    setCurrentYear(currentYear + 1);
  };

  const handleMonthClick = (monthIndex: number) => {
    const monthString = format(new Date(currentYear, monthIndex, 1), 'yyyy-MM');
    if (hasProductionsOnMonth(monthString)) {
      setSelectedMonth(monthString);
      setShowMonthModal(true);
    }
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-500';
      case 'accepted':
        return 'bg-green-500';
      case 'rejected':
        return 'bg-red-500';
      case 'delivered':
        return 'bg-blue-500';
      default:
        return 'bg-gray-500';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Carregando calendário...</div>
      </div>
    );
  }

  if (failed) return <LoadError what={`as produções de ${currentYear}`} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("font-medium", isMobile ? "text-xs" : "text-sm")}>
              Total de Produções
            </CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={cn("font-bold", isMobile ? "text-xl" : "text-2xl")}>
              {yearMetrics.totalProductions}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("font-medium", isMobile ? "text-xs" : "text-sm")}>
              Tipos de Produtos
            </CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={cn("font-bold", isMobile ? "text-xl" : "text-2xl")}>
              {yearMetrics.totalProductTypes}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("font-medium", isMobile ? "text-xs" : "text-sm")}>
              Produtores Ativos
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={cn("font-bold", isMobile ? "text-xl" : "text-2xl")}>
              {yearMetrics.totalMembers}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className={cn("font-medium", isMobile ? "text-xs" : "text-sm")}>
              Quantidade Total
            </CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={cn("font-bold", isMobile ? "text-xl" : "text-2xl")}>
              {yearMetrics.totalQuantity.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">kg produzidos</p>
          </CardContent>
        </Card>
      </div>

      {/* Navegação do ano */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          onClick={handlePreviousYear}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        
        <h3 className="text-lg font-semibold">
          {currentYear}
        </h3>
        
        <Button
          variant="outline"
          size="sm"
          onClick={handleNextYear}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Legenda */}
      <div className={cn(
        "flex flex-wrap gap-3 text-xs text-muted-foreground",
        isMobile ? "gap-2" : "gap-4"
      )}>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-yellow-500" />
          <span>Pendente</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-green-500" />
          <span>Aceito</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <span>Rejeitado</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-blue-500" />
          <span>Entregue</span>
        </div>
      </div>

      {/* Grade de Meses */}
      <div className={cn(
        "grid gap-3 md:gap-4",
        isMobile ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      )}>
        {months.map((monthName, index) => {
          const monthString = format(new Date(currentYear, index, 1), 'yyyy-MM');
          const count = getProductionCountForMonth(monthString);
          const hasProductions = hasProductionsOnMonth(monthString);
          const statusCounts = getStatusCountsForMonth(monthString);

          return (
            <Card
              key={index}
              className={cn(
                "cursor-pointer transition-colors hover:bg-accent/50",
                hasProductions ? "border-primary/50" : "border-muted"
              )}
              onClick={() => handleMonthClick(index)}
            >
              <CardHeader className={cn("pb-2", isMobile && "pb-1")}>
                <CardTitle className={cn(
                  "font-medium text-center",
                  isMobile ? "text-sm" : "text-sm"
                )}>
                  {monthName}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-center space-y-2">
                  <div className={cn("font-bold", isMobile ? "text-xl" : "text-2xl")}>
                    {hasProductions ? count : 0}
                  </div>
                  <p className="text-xs text-muted-foreground">produções</p>
                  
                  {hasProductions && (
                    <>
                      <div className={cn("flex gap-1 justify-center", isMobile ? "mb-1" : "mb-2")}>
                        {Object.entries(statusCounts).map(([status, statusCount]) => (
                          <div
                            key={status}
                            className={cn(
                              "w-2 h-2 rounded-full",
                              getStatusColor(status)
                            )}
                            title={`${status}: ${statusCount}`}
                          />
                        ))}
                      </div>
                      
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground font-medium">Produtos:</p>
                        <div className="flex flex-wrap gap-1 justify-center">
                          {getProductTypesForMonth(monthString).slice(0, isMobile ? 3 : 5).map((product, productIndex) => (
                            <span
                              key={productIndex}
                              className={cn(
                                "rounded-md bg-primary/10 text-primary border border-primary/20",
                                isMobile ? "text-xs px-1.5 py-0.5" : "text-xs px-2 py-1"
                              )}
                            >
                              {isMobile && product.length > 8 ? product.substring(0, 8) + '...' : product}
                            </span>
                          ))}
                          {isMobile && getProductTypesForMonth(monthString).length > 3 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">
                              +{getProductTypesForMonth(monthString).length - 3}
                            </span>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Modal de detalhes do mês */}
      {selectedMonth && (
        <ProductionDayModal
          open={showMonthModal}
          onOpenChange={setShowMonthModal}
          date={new Date(selectedMonth + '-01')}
          productions={getProductionsForMonth(selectedMonth)}
        />
      )}
    </div>
  );
};

export default ProductionCalendarView;