import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileText, Settings, Plus, Package, Users } from 'lucide-react';
import { NFeDashboard } from '@/components/nfe/NFeDashboard';
import { NFeList } from '@/components/nfe/NFeList';
import { NFeForm } from '@/components/nfe/NFeForm';
import { NFeConfig } from '@/components/nfe/NFeConfig';
import { ProductFiscalGrid } from '@/components/nfe/ProductFiscalGrid';
import { DestinatariosManager } from '@/components/nfe/DestinatariosManager';
import { useSearchParams } from 'react-router-dom';
import { useNFeDocuments } from '@/hooks/useNFeDocuments';
import { useToast } from '@/hooks/use-toast';

const NFe = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'dashboard');
  const [reissueDocument, setReissueDocument] = useState<any | null>(null);
  const { getDocumentForReissue } = useNFeDocuments();
  const { toast } = useToast();

  const handleReissue = async (documentId: string) => {
    const result = await getDocumentForReissue(documentId);
    if ((result as any).error || !(result as any).data) {
      toast({ title: 'Erro ao carregar nota', description: (result as any).error, variant: 'destructive' });
      return;
    }
    setReissueDocument((result as any).data);
    handleTabChange('emit');
  };

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) setActiveTab(tab);
  }, [searchParams]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams(value === 'dashboard' ? {} : { tab: value });
  };


  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Nota Fiscal Eletrônica</h1>
        <p className="text-muted-foreground">Emita e acompanhe NF-e de vendas e contratos.</p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">

        <TabsList className="flex-wrap">
          <TabsTrigger value="dashboard" className="gap-2">
            <FileText className="h-4 w-4" />
            Dashboard
          </TabsTrigger>
          <TabsTrigger value="list" className="gap-2">
            <FileText className="h-4 w-4" />
            Notas Emitidas
          </TabsTrigger>
          <TabsTrigger value="emit" className="gap-2">
            <Plus className="h-4 w-4" />
            Emitir NFe
          </TabsTrigger>
          <TabsTrigger value="fiscal" className="gap-2">
            <Package className="h-4 w-4" />
            Dados Fiscais
          </TabsTrigger>
          <TabsTrigger value="destinatarios" className="gap-2">
            <Users className="h-4 w-4" />
            Destinatários
          </TabsTrigger>
          <TabsTrigger value="config" className="gap-2">
            <Settings className="h-4 w-4" />
            Configuração
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">
          <NFeDashboard />
        </TabsContent>
        <TabsContent value="list">
          <NFeList
            onEmitClick={() => {
              setReissueDocument(null);
              handleTabChange('emit');
            }}
            onReissueClick={handleReissue}
          />
        </TabsContent>
        <TabsContent value="emit">
          <NFeForm
            key={reissueDocument?.id || 'novo'}
            reissueDocument={reissueDocument}
            onDiscardReissue={() => setReissueDocument(null)}
            onSuccess={() => {
              setReissueDocument(null);
              handleTabChange('list');
            }}
          />
        </TabsContent>
        <TabsContent value="fiscal">
          <ProductFiscalGrid />
        </TabsContent>
        <TabsContent value="destinatarios">
          <DestinatariosManager />
        </TabsContent>
        <TabsContent value="config">
          <NFeConfig />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default NFe;
