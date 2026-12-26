import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import LeadsList from './LeadsList';
import LeadSearchForm from './LeadSearchForm';
import TextosProspeccaoList from './TextosProspeccaoList';

const ComercialTab = () => {
  return (
    <Tabs defaultValue="leads" className="space-y-4">
      <TabsList>
        <TabsTrigger value="leads">Leads</TabsTrigger>
        <TabsTrigger value="prospectar">Prospectar</TabsTrigger>
        <TabsTrigger value="textos">Textos de Prospecção</TabsTrigger>
      </TabsList>

      <TabsContent value="leads">
        <LeadsList />
      </TabsContent>
      <TabsContent value="prospectar">
        <LeadSearchForm />
      </TabsContent>
      <TabsContent value="textos">
        <TextosProspeccaoList />
      </TabsContent>
    </Tabs>
  );
};

export default ComercialTab;
