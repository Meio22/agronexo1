import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ShoppingCart, Plus, Package, MapPin, Star, Calendar, Shield, Award, Download } from 'lucide-react';
import { toast } from 'sonner';
import MarketplaceCartModal from '@/components/MarketplaceCartModal';
import ExternalUserCartModal from '@/components/ExternalUserCartModal';
import GovernmentEntityModal from '@/components/GovernmentEntityModal';
import MarketplaceFilters from '@/components/MarketplaceFilters';
import ContractDashboard from '@/components/ContractDashboard';
import ExternalUserOrderHistory from '@/components/ExternalUserOrderHistory';
import { generateCatalogPDF } from '@/utils/catalogPrint';
import { useUserProfile } from '@/hooks/useUserProfile';
import { formatDateBR } from '@/utils/dateUtils';

interface ProductionOffer {
  id: string;
  member_id: string;
  member_name: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string;
  acceptance_deadline: string;
  quality_grade: string;
  production_notes?: string;
  government_program?: string;
  paa_modality?: string;
  pnae_priorities?: string[];
  is_organic?: boolean;
  dap_number?: string;
  organic_certification?: string;
  image_url?: string;
  location: string;
  community_project: string;
  paa_remaining?: number;
  pnae_remaining?: number;
  is_near_limit?: boolean;
  isContractProduct?: boolean;
}

interface CartItem {
  production_id: string;
  product_type: string;
  member_name: string;
  requested_quantity: number;
  unit: string;
  estimated_price?: number;
}

const Marketplace = () => {
  const { isExternalUser, getUserContract, loading: profileLoading } = useUserProfile();
  const contractInfo = getUserContract();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterProduct, setFilterProduct] = useState('all');
  const [filterRegion, setFilterRegion] = useState('');
  const [filterProducer, setFilterProducer] = useState('all');
  const [productionDateFrom, setProductionDateFrom] = useState('');
  const [productionDateTo, setProductionDateTo] = useState('');
  const [acceptanceDateFrom, setAcceptanceDateFrom] = useState('');
  const [acceptanceDateTo, setAcceptanceDateTo] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);
  const [isEntityModalOpen, setIsEntityModalOpen] = useState(false);

  const clearFilters = () => {
    setSearchTerm('');
    setFilterProduct('all');
    setFilterRegion('');
    setFilterProducer('all');
    setProductionDateFrom('');
    setProductionDateTo('');
    setAcceptanceDateFrom('');
    setAcceptanceDateTo('');
  };

  // Fetch pending productions as marketplace offers
  // Para usuários externos, só executa quando o contrato estiver carregado
  const { data: offers = [], isLoading } = useQuery({
    queryKey: ['marketplace-offers', isExternalUser(), contractInfo?.contract_id],
    enabled: !profileLoading && (!isExternalUser() || !!contractInfo?.contract_id),
    queryFn: async () => {
      let query = supabase
        .from('member_production')
        .select(`
          id,
          member_id,
          product_type,
          quantity,
          unit,
          production_date,
          acceptance_deadline,
          quality_grade,
          notes,
          government_program,
          paa_modality,
          pnae_priorities,
          is_organic,
          dap_number,
          organic_certification,
          members!inner (
            id,
            name,
            community_id,
            project_id
          )
        `)
        .gt('quantity', 0);

      // Para usuários externos, remover filtros de status e data de aceitação
      // Para usuários internos, manter os filtros
      if (!isExternalUser()) {
        query = query
          .eq('status', 'pending')
          .gte('acceptance_deadline', new Date().toISOString());
      }

      let contractProductTypes: string[] = [];
      
      // Se for usuário externo, filtrar apenas produtores e produtos do contrato
      if (isExternalUser()) {
        if (contractInfo?.contract_id) {
          // Buscar produtos do contrato
          const { data: contractProducts } = await supabase
            .from('contract_products')
            .select('product_type')
            .eq('contract_id', contractInfo.contract_id);
          
          contractProductTypes = contractProducts?.map(cp => cp.product_type) || [];
          
          // Buscar produtores vinculados ao contrato
          const { data: contractMembers } = await supabase
            .from('contract_product_members')
            .select('member_id, contract_products!inner(contract_id)')
            .eq('contract_products.contract_id', contractInfo.contract_id);

          console.log('External user contract info:', contractInfo);
          console.log('Contract products:', contractProductTypes);
          console.log('Contract members found:', contractMembers);

          if (contractMembers && contractMembers.length > 0 && contractProductTypes.length > 0) {
            const memberIds = contractMembers.map(cm => cm.member_id);
            console.log('Filtering by member IDs:', memberIds);
            console.log('Filtering by product types:', contractProductTypes);
            
            // Filtrar por produtores vinculados E por produtos do contrato (sem substituições)
            query = query
              .in('member_id', memberIds)
              .in('product_type', contractProductTypes);
          } else {
            // Se não há produtores ou produtos vinculados, retornar vazio
            console.log('No contract members or products found, returning empty');
            return [];
          }
        } else {
          // Se não tem contrato carregado ainda, retornar vazio (vai recarregar quando tiver)
          console.log('No contract info yet, returning empty');
          return [];
        }
      }

      const { data: productions, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;

      // Get communities and projects separately for location info
      const { data: communities } = await supabase
        .from('communities')
        .select('id, name, city');

      const { data: projects } = await supabase
        .from('projects')
        .select('id, name');

      // Get product images
      const { data: products } = await supabase
        .from('products')
        .select('name, image_url');

      // Get producer limits
      const memberIds = [...new Set(productions?.map(p => p.member_id) || [])];
      const { data: limits } = await supabase
        .from('producer_program_limits')
        .select('*')
        .in('member_id', memberIds)
        .eq('year', new Date().getFullYear());

      // Create lookups
      const communityMap = communities?.reduce((acc, c) => ({ ...acc, [c.id]: c }), {}) || {};
      const projectMap = projects?.reduce((acc, p) => ({ ...acc, [p.id]: p }), {}) || {};
      const productImageMap = products?.reduce((acc, product) => {
        const normalizedName = product.name?.trim().toUpperCase().replace(/\s+/g, ' ');
        if (normalizedName && product.image_url) {
          acc[normalizedName] = product.image_url;
        }
        return acc;
      }, {} as Record<string, string>) || {};
      const limitsMap = limits?.reduce((acc, l) => ({ 
        ...acc, 
        [`${l.member_id}_${l.program_type}`]: l 
      }), {}) || {};

      return productions?.map(production => {
        const member = production.members;
        const community = member?.community_id ? communityMap[member.community_id] : null;
        const project = member?.project_id ? projectMap[member.project_id] : null;
        
        const paaLimits = limitsMap[`${production.member_id}_PAA`];
        const pnaeLimits = limitsMap[`${production.member_id}_PNAE`];

        return {
          id: production.id,
          member_id: production.member_id,
          member_name: member?.name || 'N/A',
          product_type: production.product_type,
          quantity: production.quantity,
          unit: production.unit,
          production_date: production.production_date,
          acceptance_deadline: production.acceptance_deadline,
          quality_grade: production.quality_grade,
          production_notes: production.notes,
          government_program: production.government_program,
          paa_modality: production.paa_modality,
          pnae_priorities: production.pnae_priorities || [],
          is_organic: production.is_organic,
          dap_number: production.dap_number,
          organic_certification: production.organic_certification,
          image_url: productImageMap[production.product_type?.trim().toUpperCase().replace(/\s+/g, ' ')],
          location: community?.city || (project ? `Projeto: ${project.name}` : 'Sem localização'),
          community_project: community?.name || project?.name || 'N/A',
          paa_remaining: paaLimits?.remaining_amount || 0,
          pnae_remaining: pnaeLimits?.remaining_amount || 0,
          is_near_limit: (paaLimits && paaLimits.remaining_amount < 2000) || (pnaeLimits && pnaeLimits.remaining_amount < 2000),
          isContractProduct: contractProductTypes.includes(production.product_type)
        };
      }) || [];
    }
  });

  // Get unique product types and producers for filters
  const productTypes = [...new Set(offers.map(offer => offer.product_type))].sort();
  const producers = [...new Set(offers.map(offer => offer.member_name))].sort();

  // Apply filters to offers
  const filteredOffers = offers.filter(offer => {
    // Search term filter
    if (searchTerm && !offer.product_type?.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !offer.member_name?.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }

    // Product type filter
    if (filterProduct !== 'all' && offer.product_type !== filterProduct) {
      return false;
    }

    // Region filter
    if (filterRegion && !offer.location?.toLowerCase().includes(filterRegion.toLowerCase()) &&
        !(offer.community_project ?? '').toLowerCase().includes(filterRegion.toLowerCase())) {
      return false;
    }

    // Producer filter
    if (filterProducer !== 'all' && offer.member_name !== filterProducer) {
      return false;
    }

    // Date filters
    if (productionDateFrom && new Date(offer.production_date) < new Date(productionDateFrom)) {
      return false;
    }
    if (productionDateTo && new Date(offer.production_date) > new Date(productionDateTo)) {
      return false;
    }
    if (acceptanceDateFrom && new Date(offer.acceptance_deadline) < new Date(acceptanceDateFrom)) {
      return false;
    }
    if (acceptanceDateTo && new Date(offer.acceptance_deadline) > new Date(acceptanceDateTo)) {
      return false;
    }

    return true;
  });

  const addToCart = (offer: ProductionOffer, quantity: number) => {
    const existingItem = cart.find(item => item.production_id === offer.id);
    
    if (existingItem) {
      setCart(cart.map(item => 
        item.production_id === offer.id 
          ? { ...item, requested_quantity: quantity }
          : item
      ));
    } else {
      setCart([...cart, {
        production_id: offer.id,
        product_type: offer.product_type,
        member_name: offer.member_name,
        requested_quantity: quantity,
        unit: offer.unit
      }]);
    }
    
    toast.success('Produto adicionado ao carrinho');
  };

  const removeFromCart = (productionId: string) => {
    setCart(cart.filter(item => item.production_id !== productionId));
    toast.success('Produto removido do carrinho');
  };

  const clearCart = () => {
    setCart([]);
  };

  const handleDownloadCatalog = async () => {
    if (filteredOffers.length === 0) {
      toast.error('Nenhum produto disponível para gerar o catálogo');
      return;
    }

    try {
      toast.info('Gerando catálogo PDF...');
      await generateCatalogPDF(filteredOffers);
      toast.success('Catálogo baixado com sucesso!');
    } catch (error) {
      console.error('Erro detalhado ao gerar catálogo:', error);
      const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
      toast.error(`Erro ao gerar o catálogo: ${errorMessage}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Marketplace B2G</h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Ofertas disponíveis para compras governamentais PAA e PNAE
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isExternalUser() && (
            <Button 
              onClick={handleDownloadCatalog}
              className="hidden sm:flex items-center gap-2"
              variant="secondary"
              disabled={filteredOffers.length === 0}
            >
              <Download className="h-4 w-4" />
              Baixar Catálogo
            </Button>
          )}
          <Button 
            onClick={() => setIsCartModalOpen(true)} 
            className="flex items-center gap-2"
            variant="outline"
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">Carrinho</span> ({cart.length})
          </Button>
        </div>
      </div>

      <Tabs defaultValue={isExternalUser() ? "dashboard" : "offers"} className="w-full">
        {isExternalUser() ? (
          <TabsList className="mb-6 w-full flex flex-wrap h-auto gap-1 sm:gap-0 sm:h-10 sm:w-auto">
            <TabsTrigger value="dashboard" className="flex-1 sm:flex-none text-xs sm:text-sm">Dashboard</TabsTrigger>
            <TabsTrigger value="offers" className="flex-1 sm:flex-none text-xs sm:text-sm">Fazer Pedido</TabsTrigger>
            <TabsTrigger value="orders" className="flex-1 sm:flex-none text-xs sm:text-sm">Extrato</TabsTrigger>
          </TabsList>
        ) : (
          <TabsList className="mb-6">
            <TabsTrigger value="offers">Ofertas Disponíveis</TabsTrigger>
            <TabsTrigger value="entities">Entidades</TabsTrigger>
          </TabsList>
        )}

        {/* Dashboard para usuários externos */}
        {isExternalUser() && contractInfo && (
          <TabsContent value="dashboard">
            <ContractDashboard 
              contractId={contractInfo.contract_id} 
              contractName={contractInfo.contract_name} 
            />
          </TabsContent>
        )}

        <TabsContent value="offers" className="space-y-4">
          {/* Filters */}
          <MarketplaceFilters
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            filterProduct={filterProduct}
            onFilterProductChange={setFilterProduct}
            filterRegion={filterRegion}
            onFilterRegionChange={setFilterRegion}
            filterProducer={filterProducer}
            onFilterProducerChange={setFilterProducer}
            productionDateFrom={productionDateFrom}
            onProductionDateFromChange={setProductionDateFrom}
            productionDateTo={productionDateTo}
            onProductionDateToChange={setProductionDateTo}
            acceptanceDateFrom={acceptanceDateFrom}
            onAcceptanceDateFromChange={setAcceptanceDateFrom}
            acceptanceDateTo={acceptanceDateTo}
            onAcceptanceDateToChange={setAcceptanceDateTo}
            productTypes={productTypes}
            producers={producers}
            onClearFilters={clearFilters}
          />

          {/* Offers Grid */}
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[...Array(6)].map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <div className="h-48 bg-muted rounded-t-lg"></div>
                  <CardContent className="p-4">
                    <div className="h-4 bg-muted rounded mb-2"></div>
                    <div className="h-3 bg-muted rounded"></div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredOffers.map(offer => (
                <OfferCard 
                  key={offer.id} 
                  offer={offer} 
                  onAddToCart={addToCart}
                  isInCart={cart.some(item => item.production_id === offer.id)}
                  isExternalUser={isExternalUser()}
                />
              ))}
            </div>
          )}

          {filteredOffers.length === 0 && !isLoading && (
            <div className="text-center py-12">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">Nenhuma oferta encontrada</h3>
              <p className="text-muted-foreground">
                Tente ajustar os filtros ou aguarde novas ofertas serem cadastradas.
              </p>
            </div>
          )}
        </TabsContent>

        {/* Extrato de pedidos para usuários externos */}
        {isExternalUser() && contractInfo && (
          <TabsContent value="orders">
            <ExternalUserOrderHistory contractId={contractInfo.contract_id} />
          </TabsContent>
        )}

        {!isExternalUser() && (
          <TabsContent value="entities">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Entidades Governamentais</h2>
              <Button onClick={() => setIsEntityModalOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Nova Entidade
              </Button>
            </div>
            {/* Government entities list would go here */}
          </TabsContent>
        )}
      </Tabs>

      {/* Modal para usuários internos */}
      {!isExternalUser() && (
        <MarketplaceCartModal
          isOpen={isCartModalOpen}
          onClose={() => setIsCartModalOpen(false)}
          cart={cart}
          onRemoveItem={removeFromCart}
          onClearCart={clearCart}
        />
      )}

      {/* Modal para usuários externos */}
      {isExternalUser() && contractInfo && (
        <ExternalUserCartModal
          isOpen={isCartModalOpen}
          onClose={() => setIsCartModalOpen(false)}
          cart={cart}
          onRemoveItem={removeFromCart}
          onClearCart={clearCart}
          contractId={contractInfo.contract_id}
          contractName={contractInfo.contract_name}
        />
      )}

      <GovernmentEntityModal
        isOpen={isEntityModalOpen}
        onClose={() => setIsEntityModalOpen(false)}
      />
    </div>
  );
};

interface OfferCardProps {
  offer: ProductionOffer;
  onAddToCart: (offer: ProductionOffer, quantity: number) => void;
  isInCart: boolean;
  isExternalUser: boolean;
}

const OfferCard = ({ offer, onAddToCart, isInCart, isExternalUser }: OfferCardProps) => {
  const [quantity, setQuantity] = useState(1);

  const isExpiringSoon = offer.acceptance_deadline && 
    new Date(offer.acceptance_deadline) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return (
    <Card className="hover:shadow-md transition-shadow">
      {offer.image_url && (
        <div className="relative w-full h-48 bg-muted rounded-t-lg flex items-center justify-center">
          <img 
            src={offer.image_url} 
            alt={offer.product_type}
            className="max-w-full max-h-full object-contain rounded-t-lg"
          />
        </div>
      )}
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">{offer.product_type}</CardTitle>
            <p className="text-sm text-muted-foreground">{offer.member_name}</p>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              {offer.quality_grade === 'A' && (
                <Star className="h-4 w-4 text-yellow-500" />
              )}
              {isExpiringSoon && (
                <Badge variant="destructive" className="text-xs">
                  Expira em breve
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              {offer.is_organic && (
                <Badge variant="outline" className="text-xs">
                  <Award className="h-3 w-3 mr-1" />
                  Orgânico
                </Badge>
              )}
            </div>
            {/* Para usuários externos, todos os produtos são do contrato */}
            {isExternalUser && (
              <Badge className="bg-green-600 hover:bg-green-700 text-xs">
                <Package className="h-3 w-3 mr-1" />
                Produto do Contrato
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-muted-foreground">Quantidade:</span>
            <p className="font-medium">{offer.quantity} {offer.unit}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Qualidade:</span>
            <p className="font-medium">{offer.quality_grade}</p>
          </div>
        </div>

        {/* PAA/PNAE specific info */}
        {(offer.paa_modality || offer.pnae_priorities?.length) && (
          <div className="text-sm bg-muted/50 p-2 rounded">
            {offer.paa_modality && (
              <p><span className="text-muted-foreground">Modalidade PAA:</span> {offer.paa_modality}</p>
            )}
            {offer.pnae_priorities?.length > 0 && (
              <p><span className="text-muted-foreground">Prioridades PNAE:</span> {offer.pnae_priorities.join(', ')}</p>
            )}
          </div>
        )}

        {/* Limits info */}
        {offer.is_near_limit && (
          <Badge variant="outline" className="w-full justify-center text-xs">
            ⚠️ Produtor próximo do limite anual
          </Badge>
        )}

        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-1">
            <Calendar className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Produção:</span>
            <span className="font-medium">
              {formatDateBR(offer.production_date)}
            </span>
          </div>
          
          <div className="flex items-center gap-1">
            <Calendar className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Aceitar até:</span>
            <span className="font-medium">
              {formatDateBR(offer.acceptance_deadline)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <MapPin className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Local:</span>
            <span className="font-medium">
              {offer.community_project && offer.location 
                ? `${offer.community_project}, ${offer.location}`
                : offer.location || offer.community_project
              }
            </span>
          </div>
        </div>

        {offer.production_notes && (
          <p className="text-xs text-muted-foreground bg-muted p-2 rounded">
            {offer.production_notes}
          </p>
        )}

        <div className="flex items-center gap-2 pt-2">
          <Input
            type="number"
            min="1"
            max={offer.quantity}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="w-20"
          />
          <Button 
            onClick={() => onAddToCart(offer, quantity)}
            disabled={isInCart}
            className="flex-1"
            variant={isInCart ? "secondary" : "default"}
          >
            {isInCart ? "No carrinho" : "Adicionar"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default Marketplace;