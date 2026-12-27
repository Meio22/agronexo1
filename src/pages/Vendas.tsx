import React from "react";
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MessageSquare, ShoppingCart, Send, Store, Package, UserPlus, Sparkles, Users } from 'lucide-react';
import InboxWhatsApp from '@/components/vendas/InboxWhatsApp';
import PedidosWhatsAppList from '@/components/vendas/PedidosWhatsAppList';
import DisparadorTab from '@/components/vendas/DisparadorTab';
import CatalogoConfigTab from '@/components/vendas/CatalogoConfigTab';
import EstoqueVendasTab from '@/components/vendas/EstoqueVendasTab';
import ComercialTab from '@/components/vendas/ComercialTab';
import ClientesTab from '@/components/vendas/clientes/ClientesTab';
import ProspeccaoIATab from '@/components/vendas/prospeccao/ProspeccaoIATab';

const ABAS = ['inbox', 'pedidos', 'clientes', 'disparador', 'prospeccao', 'comercial', 'produtos', 'catalogo'];

const Vendas = () => {
  const [params, setParams] = useSearchParams();
  const aba = ABAS.includes(params.get('aba') ?? '') ? params.get('aba')! : 'inbox', busca = params.get('busca') ?? '';
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vendas</h1>
        <p className="text-muted-foreground">Gerencie conversas, pedidos, disparos e catálogo</p>
      </div>

      <Tabs value={aba} onValueChange={(v) => setParams({ aba: v }, { replace: true })} className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="inbox" className="gap-2">
            <MessageSquare className="h-4 w-4" />
            Inbox
          </TabsTrigger>
          <TabsTrigger value="pedidos" className="gap-2">
            <ShoppingCart className="h-4 w-4" />
            Pedidos WhatsApp
          </TabsTrigger>
          <TabsTrigger value="clientes" className="gap-2">
            <Users className="h-4 w-4" />
            Clientes
          </TabsTrigger>
          <TabsTrigger value="disparador" className="gap-2">
            <Send className="h-4 w-4" />
            Disparador
          </TabsTrigger>
          <TabsTrigger value="prospeccao" className="gap-2">
            <Sparkles className="h-4 w-4" />
            Prospecção IA
          </TabsTrigger>
          <TabsTrigger value="comercial" className="gap-2">
            <UserPlus className="h-4 w-4" />
            Comercial
          </TabsTrigger>
          <TabsTrigger value="produtos" className="gap-2">
            <Package className="h-4 w-4" />
            Produtos
          </TabsTrigger>
          <TabsTrigger value="catalogo" className="gap-2">
            <Store className="h-4 w-4" />
            Catálogo
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inbox">
          <InboxWhatsApp />
        </TabsContent>
        <TabsContent value="pedidos">
          <PedidosWhatsAppList />
        </TabsContent>
        <TabsContent value="clientes">
          <ClientesTab key={busca} buscaInicial={busca} />
        </TabsContent>
        <TabsContent value="disparador">
          <DisparadorTab />
        </TabsContent>
        <TabsContent value="prospeccao">
          <ProspeccaoIATab />
        </TabsContent>
        <TabsContent value="comercial">
          <ComercialTab />
        </TabsContent>
        <TabsContent value="produtos">
          <EstoqueVendasTab />
        </TabsContent>
        <TabsContent value="catalogo">
          <CatalogoConfigTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Vendas;
