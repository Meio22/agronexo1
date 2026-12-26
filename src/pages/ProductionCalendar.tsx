import React from 'react';
import ProductionCalendarView from '@/components/ProductionCalendarView';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const ProductionCalendar = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Calendário Produtivo</h1>
        <p className="text-muted-foreground">
          Visualize as produções registradas organizadas por data de produção
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Produções por Data</CardTitle>
          <CardDescription>
            Clique em uma data para ver os detalhes das produções
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProductionCalendarView />
        </CardContent>
      </Card>
    </div>
  );
};

export default ProductionCalendar;