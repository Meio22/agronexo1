import { usePagination } from '@/hooks/usePagination';
import { TablePagination } from '@/components/ui/TablePagination';
import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO, differenceInDays, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoadError } from '@/components/ui/LoadError';
import { Plus, Edit, Trash2, Check, X, Truck, MapPin, Package, Tag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import { Member, MemberProduction, PAAContract } from '@/types';
import ProductionForm from '@/components/ProductionForm';
import AcceptProductionModal from '@/components/AcceptProductionModal';
import DeliveryModal from '@/components/DeliveryModal';
import ProductModal from '@/components/ProductModal';
import CategoryModal from '@/components/CategoryModal';
import ProductionFilters from '@/components/ProductionFilters';
import ExportButtons from '@/components/ExportButtons';
import LinkProductionToContractModal from '@/components/LinkProductionToContractModal';
import { Link2, AlertTriangle } from 'lucide-react';
import { productKey, formatProductLabel } from '@/utils/productKey';

interface ProductionWithMember extends MemberProduction {
  member_name: string;
  member_city?: string;
  member_whatsapp?: string;
  community_name?: string;
}

interface ContractWithProduction extends PAAContract {
  member_production: {
    product_type: string;
    quantity: number;
    unit: string;
    member_name: string;
    members: {
      name: string;
      city?: string;
      communities?: {
        name: string;
      };
    };
  };
  production_delivery?: {
    delivery_location?: string;
    expected_delivery_date?: string;
    actual_delivery_date?: string;
    delivery_status: string;
  };
}

interface Product {
  id: string;
  name: string;
  category?: string;
  unit: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface Category {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const Production = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [productions, setProductions] = useState<ProductionWithMember[]>([]);
  const [productionsFailed, setProductionsFailed] = useState(false);
  const [contractsFailed, setContractsFailed] = useState(false);
  const [filteredProductions, setFilteredProductions] = useState<ProductionWithMember[]>([]);
  const [contracts, setContracts] = useState<ContractWithProduction[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [communities, setCommunities] = useState<Array<{ name: string }>>([]);
  const [showForm, setShowForm] = useState(false);
  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingProduction, setEditingProduction] = useState<MemberProduction | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [selectedProduction, setSelectedProduction] = useState<ProductionWithMember | null>(null);
  const [selectedContract, setSelectedContract] = useState<ContractWithProduction | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('pending');
  const [linkedProductionIds, setLinkedProductionIds] = useState<Set<string>>(new Set());
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [productionToLink, setProductionToLink] = useState<ProductionWithMember | null>(null);
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProduct, setSelectedProduct] = useState('all');
  const [selectedCommunity, setSelectedCommunity] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [acceptanceDeadlineFilter, setAcceptanceDeadlineFilter] = useState('all');
  
  const { toast } = useToast();

  useEffect(() => {
    if (organizationId) {
      fetchData();
    }
  }, [organizationId]);

  useEffect(() => {
    applyFilters();
  }, [productions, searchTerm, selectedProduct, selectedCommunity, selectedCategory, acceptanceDeadlineFilter, activeTab]);

  const fetchData = async () => {
    await Promise.all([fetchProductions(), fetchContracts(), fetchMembers(), fetchProducts(), fetchCategories(), fetchCommunities(), fetchProductionLinks()]);
  };

  const fetchProductionLinks = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('production_contract_links')
        .select('production_id')
        .eq('organization_id', organizationId);
      if (error) throw error;
      setLinkedProductionIds(new Set((data || []).map((d: any) => d.production_id)));
    } catch (e) {
      console.error('Erro ao carregar vínculos:', e);
    }
  };

  const fetchCommunities = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('communities')
        .select('name')
        .eq('organization_id', organizationId)
        .order('name');

      if (error) throw error;
      setCommunities(data || []);
    } catch (error) {
      console.error('Error fetching communities:', error);
    }
  };

  const applyFilters = () => {
    let filtered = productions;

    // Filter by tab status
    switch (activeTab) {
      case 'pending':
        filtered = filtered.filter(p => p.status === 'pending');
        break;
      case 'in_transit':
        // This will be handled separately for contracts
        break;
      case 'products':
        // This will be handled separately for products
        break;
      case 'all':
        // Show all productions
        break;
    }

    // Apply search term filter
    if (searchTerm) {
      filtered = filtered.filter(production =>
        production.member_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        production.product_type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        production.community_name?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply product filter (produto = nome + unidade)
    if (selectedProduct !== 'all') {
      filtered = filtered.filter(
        production => productKey(production.product_type, production.unit) === selectedProduct
      );
    }

    // Apply community filter
    if (selectedCommunity !== 'all') {
      filtered = filtered.filter(production => production.community_name === selectedCommunity);
    }

    // Apply category filter
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(production => {
        const product = products.find(p => p.name === production.product_type);
        return product?.category === selectedCategory;
      });
    }

    // Apply acceptance deadline filter
    if (acceptanceDeadlineFilter !== 'all' && activeTab === 'pending') {
      const today = startOfDay(new Date());
      
      filtered = filtered.filter(production => {
        if (!production.acceptance_deadline) return false;
        
        const deadline = startOfDay(parseISO(production.acceptance_deadline));
        const diffInDays = differenceInDays(deadline, today);
        
        switch (acceptanceDeadlineFilter) {
          case 'today':
            return diffInDays === 0;
          case 'week':
            return diffInDays >= 0 && diffInDays <= 7;
          case 'month':
            return diffInDays >= 0 && diffInDays <= 30;
          case 'overdue':
            return diffInDays < 0;
          default:
            return true;
        }
      });
    }

    setFilteredProductions(filtered);
  };

  // Get unique products from productions for filter
  const uniqueProducts = Array.from(new Set(productions.map(p => p.product_type)))
    .map(name => ({ name }));

  // Get unique categories from products
  const uniqueCategories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
    .map(name => ({ name: name || '' }));

  const fetchProductions = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('member_production')
        .select(`
          *,
          members!inner(
            name,
            city,
            whatsapp,
            communities(name)
          )
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const productionsWithMember = data?.map(item => ({
        ...item,
        member_name: item.members.name,
        member_city: item.members.city,
        member_whatsapp: item.members.whatsapp,
        community_name: item.members.communities?.name
      })) || [];
      
      setProductions(productionsWithMember);
      setProductionsFailed(false);
    } catch (error) {
      console.error('Error fetching productions:', error);
      setProductionsFailed(true);
    }
  };

  const fetchContracts = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('paa_contracts')
        .select(`
          *,
          member_production!inner(
            product_type,
            quantity,
            unit,
            members!inner(
              name,
              city,
              communities(name)
            )
          ),
          production_delivery(
            delivery_location,
            expected_delivery_date,
            actual_delivery_date,
            delivery_status
          )
        `)
        .eq('organization_id', organizationId)
        .neq('contract_number', 'AUTO-0af9cfe6')
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const contractsWithDetails = data?.map(item => ({
        ...item,
        contract_type: item.contract_type || 'PAA',
        value_per_kg: item.value_per_kg || 0,
        member_production: {
          ...item.member_production,
          member_name: item.member_production.members.name,
          members: item.member_production.members
        },
        production_delivery: item.production_delivery?.[0] || null
      })) || [];
      
      setContracts(contractsWithDetails);
      setContractsFailed(false);
    } catch (error) {
      console.error('Error fetching contracts:', error);
      setContractsFailed(true);
    }
  };

  const fetchMembers = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('status', 'active')
        .order('name');

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      console.error('Error fetching members:', error);
    }
  };

  const fetchProducts = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const fetchCategories = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('products')
        .select('category')
        .eq('organization_id', organizationId)
        .not('category', 'is', null)
        .neq('category', '');

      if (error) throw error;
      
      // Criar categorias únicas a partir dos produtos
      const uniqueCategories = Array.from(new Set(data?.map(p => p.category))).map((category, index) => ({
        id: `cat-${index}`,
        name: category || '',
        description: `Categoria ${category}`,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));
      
      setCategories(uniqueCategories);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const handleSubmit = async (productionData: any) => {
    setIsLoading(true);
    try {
      const sanitizedData = {
        ...productionData,
        available_until: productionData.available_until || null,
        acceptance_deadline: productionData.acceptance_deadline || null,
        organization_id: organizationId,
      };

      if (editingProduction) {
        const { error } = await supabase
          .from('member_production')
          .update(sanitizedData)
          .eq('id', editingProduction.id);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produção atualizada com sucesso'
        });
      } else {
        const { error } = await supabase
          .from('member_production')
          .insert([sanitizedData]);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produção registrada com sucesso'
        });
      }

      fetchProductions();
      setShowForm(false);
      setEditingProduction(null);
    } catch (error) {
      console.error('Error saving production:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar produção',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptProduction = async (contractData: any) => {
    setIsLoading(true);
    try {
      const hasContract = !!contractData.contract_product_id;

      if (hasContract) {
        // Criar o vínculo na tabela production_contract_links
        const { error: linkError } = await supabase
          .from('production_contract_links')
          .insert([{
            production_id: contractData.production_id,
            contract_product_id: contractData.contract_product_id,
            linked_quantity: contractData.linked_quantity,
            organization_id: organizationId
          }]);

        if (linkError) throw linkError;
      }

      // Atualizar status da produção para "accepted"
      const { error: updateError } = await supabase
        .from('member_production')
        .update({ status: 'accepted' })
        .eq('id', contractData.production_id);

      if (updateError) throw updateError;

      if (hasContract) {
        // Buscar o contrato real vinculado
        const { data: contractProduct, error: contractProductError } = await supabase
          .from('contract_products')
          .select('contract_id, contracts!inner(*)')
          .eq('id', contractData.contract_product_id)
          .single();

        if (contractProductError) throw contractProductError;

        // Criar contrato PAA usando informações do contrato real
        const { data: contract, error: contractError } = await supabase
          .from('paa_contracts')
          .insert([{
            production_id: contractData.production_id,
            contract_number: contractProduct.contracts.name || `VINCULO-${Date.now()}`,
            contract_type: 'Vinculado',
            value_per_kg: contractData.value_per_kg || 0,
            contract_value: (contractData.value_per_kg || 0) * contractData.linked_quantity,
            expected_pickup_date: contractData.expected_pickup_date,
            message_to_producer: contractData.message_to_producer,
            organization_id: organizationId
          }])
          .select()
          .single();

        if (contractError) throw contractError;

        // Criar registro de entrega
        const { error: deliveryError } = await supabase
          .from('production_delivery')
          .insert([{
            contract_id: contract.id,
            delivery_status: 'in_transit'
          }]);

        if (deliveryError) throw deliveryError;
      }

      toast({
        title: 'Sucesso',
        description: hasContract 
          ? 'Produção aceita e vinculada ao contrato com sucesso'
          : 'Produção aceita com sucesso'
      });

      fetchData();
      setShowAcceptModal(false);
      setSelectedProduction(null);
    } catch (error) {
      console.error('Error accepting production:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao aceitar produção',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRejectProduction = async (productionId: string) => {
    if (!confirm('Tem certeza que deseja rejeitar esta produção?')) return;

    try {
      const { error } = await supabase
        .from('member_production')
        .update({ status: 'rejected' })
        .eq('id', productionId);

      if (error) throw error;
      
      toast({
        title: 'Sucesso',
        description: 'Produção rejeitada'
      });
      fetchProductions();
    } catch (error) {
      console.error('Error rejecting production:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao rejeitar produção',
        variant: 'destructive'
      });
    }
  };

  const handleDeliveryUpdate = async (deliveryData: any) => {
    setIsLoading(true);
    try {
      const { error } = await supabase
        .from('production_delivery')
        .upsert([deliveryData]);

      if (error) throw error;

      // Se foi entregue, atualizar status da produção
      if (deliveryData.delivery_status === 'delivered') {
        await supabase
          .from('member_production')
          .update({ status: 'delivered' })
          .eq('id', selectedContract?.production_id);
      }

      toast({
        title: 'Sucesso',
        description: 'Informações de entrega atualizadas'
      });

      fetchData();
      setShowDeliveryModal(false);
      setSelectedContract(null);
    } catch (error) {
      console.error('Error updating delivery:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao atualizar entrega',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este registro de produção?')) return;

    try {
      const { error } = await supabase
        .from('member_production')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast({
        title: 'Sucesso',
        description: 'Produção excluída com sucesso'
      });
      fetchProductions();
    } catch (error) {
      console.error('Error deleting production:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao excluir produção',
        variant: 'destructive'
      });
    }
  };

  const handleEdit = (production: MemberProduction) => {
    setEditingProduction(production);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingProduction(null);
  };

  const handleProductSubmit = async (productData: any) => {
    setIsLoading(true);
    try {
      const productPayload = {
        ...productData,
        organization_id: organizationId,
      };

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(productPayload)
          .eq('id', editingProduct.id);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produto atualizado com sucesso'
        });
      } else {
        const { error } = await supabase
          .from('products')
          .insert([productPayload]);

        if (error) throw error;
        toast({
          title: 'Sucesso',
          description: 'Produto cadastrado com sucesso'
        });
      }

      fetchProducts();
      fetchCategories(); // Atualizar categorias após salvar produto
      setShowProductModal(false);
      setEditingProduct(null);
    } catch (error) {
      console.error('Error saving product:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar produto',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;

    try {
      const { error } = await supabase
        .from('products')
        .update({ is_active: false })
        .eq('id', id);

      if (error) throw error;
      
      toast({
        title: 'Sucesso',
        description: 'Produto desativado com sucesso'
      });
      fetchProducts();
    } catch (error) {
      console.error('Error deleting product:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao desativar produto',
        variant: 'destructive'
      });
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProduct(product);
    setShowProductModal(true);
  };

  const handleCategorySubmit = async (categoryData: any) => {
    setIsLoading(true);
    try {
      // Como não temos uma tabela específica para categorias, 
      // vamos apenas mostrar uma mensagem informativa
      toast({
        title: 'Informação',
        description: 'Categorias são criadas automaticamente quando você cadastra produtos. Para criar uma nova categoria, cadastre um produto com essa categoria.',
        variant: 'default'
      });

      setShowCategoryModal(false);
      setEditingCategory(null);
    } catch (error) {
      console.error('Error saving category:', error);
      toast({
        title: 'Erro',
        description: 'Erro ao salvar categoria',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setShowCategoryModal(true);
  };

  const handleDeleteCategory = async (id: string) => {
    toast({
      title: 'Informação',
      description: 'Para remover uma categoria, altere todos os produtos que a utilizam ou desative-os.',
      variant: 'default'
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'accepted': return 'bg-green-100 text-green-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      case 'in_transit': return 'bg-blue-100 text-blue-800';
      case 'delivered': return 'bg-green-100 text-green-800';
      case 'planned': return 'bg-gray-100 text-gray-800';
      case 'completed': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return 'Pendente';
      case 'accepted': return 'Aceita';
      case 'rejected': return 'Rejeitada';
      case 'in_transit': return 'Em Rota';
      case 'delivered': return 'Entregue';
      case 'planned': return 'Planejado';
      case 'completed': return 'Concluído';
      default: return status;
    }
  };

  const getRowColorByAcceptanceDeadline = (acceptanceDeadline: string | null) => {
    if (!acceptanceDeadline) return '';

    const deadline = startOfDay(parseISO(acceptanceDeadline));
    const today = startOfDay(new Date());
    
    const diffInDays = differenceInDays(deadline, today);

    if (diffInDays === 0) {
      return 'bg-red-50 border-red-200';
    } else if (diffInDays > 0 && diffInDays <= 7) {
      return 'bg-yellow-50 border-yellow-200';
    } else if (diffInDays > 7) {
      return 'bg-green-50 border-green-200';
    }
    
    return '';
  };

  const pendingProductions = useMemo(() => filteredProductions.filter(p => p.status === 'pending'), [filteredProductions]);
  const inTransitContracts = useMemo(() => contracts.filter(c =>
    c.production_delivery?.delivery_status === 'in_transit' ||
    c.production_delivery?.delivery_status === 'planned' ||
    !c.production_delivery
  ), [contracts]);
  const pgPending = usePagination(pendingProductions);
  const pgTransit = usePagination(inTransitContracts);
  const pgProducts = usePagination(products);

  // Sem a lista, um zero pareceria dado real
  const noProductions = productionsFailed && productions.length === 0;
  const noContracts = contractsFailed && contracts.length === 0;

  if (showForm) {
    return (
      <div className="flex justify-center">
        <ProductionForm
          production={editingProduction}
          members={members}
          products={products}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false);
            setEditingProduction(null);
          }}
          isLoading={isLoading}
        />
      </div>
    );
  }


  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Gestão de Produção</h1>
        <div className="flex space-x-2">
          <ExportButtons
            data={activeTab === 'pending' ? pendingProductions.map(p => ({
              ...p,
              category: products.find(prod => prod.name === p.product_type)?.category || '-'
            })) : 
                  activeTab === 'in_transit' ? contracts :
                  activeTab === 'products' ? products : 
                  filteredProductions.map(p => ({
                    ...p,
                    category: products.find(prod => prod.name === p.product_type)?.category || '-'
                  }))}
            exportOptions={{
              title: `Relatório de ${activeTab === 'pending' ? 'Produções Pendentes' : 
                               activeTab === 'in_transit' ? 'Contratos em Rota' :
                               activeTab === 'products' ? 'Produtos' : 'Todas as Produções'}`,
              filename: `producao-${activeTab}`,
              columns: activeTab === 'products' ? [
                { header: 'Nome', dataKey: 'name' },
                { header: 'Categoria', dataKey: 'category' },
                { header: 'Unidade', dataKey: 'unit' },
                { header: 'Descrição', dataKey: 'description' },
                { header: 'Status', dataKey: 'is_active' }
              ] : activeTab === 'in_transit' ? [
                { header: 'Contrato', dataKey: 'contract_number' },
                { header: 'Membro', dataKey: 'member_production.member_name' },
                { header: 'Comunidade', dataKey: 'member_production.members.communities.name' },
                { header: 'Cidade', dataKey: 'member_production.members.city' },
                { header: 'Produto', dataKey: 'member_production.product_type' },
                { header: 'Quantidade', dataKey: 'member_production.quantity' },
                { header: 'Unidade', dataKey: 'member_production.unit' },
                { header: 'Valor/kg', dataKey: 'value_per_kg' },
                { header: 'Coleta Prevista', dataKey: 'expected_pickup_date', type: 'date' },
                { header: 'Status', dataKey: 'production_delivery.delivery_status' }
              ] : activeTab === 'pending' ? [
                { header: 'Membro', dataKey: 'member_name' },
                { header: 'Comunidade', dataKey: 'community_name' },
                { header: 'Cidade', dataKey: 'member_city' },
                { header: 'Produto', dataKey: 'product_type' },
                { header: 'Categoria', dataKey: 'category' },
                { header: 'Quantidade', dataKey: 'quantity' },
                { header: 'Unidade', dataKey: 'unit' },
                { header: 'Data de Produção', dataKey: 'production_date', type: 'date' },
                { header: 'Aceitar até', dataKey: 'acceptance_deadline', type: 'date' },
                { header: 'Status', dataKey: 'status' }
              ] : [
                { header: 'Membro', dataKey: 'member_name' },
                { header: 'Comunidade', dataKey: 'community_name' },
                { header: 'Cidade', dataKey: 'member_city' },
                { header: 'Produto', dataKey: 'product_type' },
                { header: 'Categoria', dataKey: 'category' },
                { header: 'Quantidade', dataKey: 'quantity' },
                { header: 'Unidade', dataKey: 'unit' },
                { header: 'Status', dataKey: 'status' },
                { header: 'Data de Produção', dataKey: 'production_date', type: 'date' },
                { header: 'Disponível até', dataKey: 'available_until', type: 'date' }
              ]
            }}
          />
          <Button 
            onClick={() => setShowCategoryModal(true)} 
            variant="outline"
            className="flex items-center space-x-2"
          >
            <Tag className="h-4 w-4" />
            <span>Gerenciar Categorias</span>
          </Button>
          <Button 
            onClick={() => setShowProductModal(true)} 
            variant="outline"
            className="flex items-center space-x-2"
          >
            <Package className="h-4 w-4" />
            <span>Gerenciar Produtos</span>
          </Button>
          <Button onClick={() => setShowForm(true)} className="flex items-center space-x-2">
            <Plus className="h-4 w-4" />
            <span>Registrar Produção</span>
          </Button>
        </div>
      </div>

      {productionsFailed && <LoadError what="as produções" onRetry={fetchProductions} />}
      {contractsFailed && <LoadError what="as coletas em rota" onRetry={fetchContracts} />}

      {/* Add filters only for pending and all tabs */}
      {(activeTab === 'pending' || activeTab === 'all') && (
        <ProductionFilters
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          selectedProduct={selectedProduct}
          onProductChange={setSelectedProduct}
          selectedCommunity={selectedCommunity}
          onCommunityChange={setSelectedCommunity}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          acceptanceDeadlineFilter={acceptanceDeadlineFilter}
          onAcceptanceDeadlineChange={setAcceptanceDeadlineFilter}
          products={uniqueProducts}
          communities={communities}
          categories={uniqueCategories}
        />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending">
            Pendentes ({noProductions ? '?' : pendingProductions.length})
          </TabsTrigger>
          <TabsTrigger value="in_transit">
            Em Rota ({noContracts ? '?' : inTransitContracts.length})
          </TabsTrigger>
          <TabsTrigger value="products">
            Produtos ({products.length})
          </TabsTrigger>
          <TabsTrigger value="categories">
            Categorias ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="all">
            Todas ({noProductions ? '?' : productions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Package className="h-5 w-5" />
                <span>Produções Aguardando Aceite</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Membro</TableHead>
                    <TableHead>Comunidade</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Qtd</TableHead>
                    <TableHead>Data Produção</TableHead>
                    <TableHead>Aceitar até</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pgPending.items.map((production) => (
                    <TableRow key={production.id} className={getRowColorByAcceptanceDeadline(production.acceptance_deadline)}>
                      <TableCell className="font-medium">{production.member_name}</TableCell>
                      <TableCell>{production.community_name || '-'}</TableCell>
                      <TableCell>{production.member_city || '-'}</TableCell>
                      <TableCell>{production.product_type}</TableCell>
                      <TableCell>{production.quantity} {production.unit}</TableCell>
                      <TableCell>
                        {production.production_date ? format(parseISO(production.production_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs ${
                          production.acceptance_deadline && differenceInDays(parseISO(production.acceptance_deadline), startOfDay(new Date())) < 0 
                            ? 'bg-red-100 text-red-800' 
                            : 'bg-green-100 text-green-800'
                        }`}>
                          {production.acceptance_deadline ? format(parseISO(production.acceptance_deadline), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {production.member_whatsapp ? (
                          <a 
                            href={`https://wa.me/${production.member_whatsapp.replace(/\D/g, '')}`}
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-green-600 hover:underline"
                          >
                            {production.member_whatsapp}
                          </a>
                        ) : '-'}
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedProduction(production);
                              setShowAcceptModal(true);
                            }}
                            className="text-green-600 hover:bg-green-50"
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRejectProduction(production.id)}
                            className="text-red-600 hover:bg-red-50"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(production)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
<TablePagination {...pgPending} />
              
              {pendingProductions.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>{noProductions ? 'A lista não foi carregada' : 'Nenhuma produção pendente encontrada'}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="in_transit">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Truck className="h-5 w-5" />
                <span>Contratos em Rota de Coleta</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contrato</TableHead>
                    <TableHead>Membro</TableHead>
                    <TableHead>Comunidade</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Valor/Kg</TableHead>
                    <TableHead>Coleta Prevista</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pgTransit.items.map((contract) => (
                    <TableRow key={contract.id}>
                      <TableCell className="font-medium">{contract.contract_number}</TableCell>
                      <TableCell>{contract.member_production.members.name}</TableCell>
                      <TableCell>{contract.member_production.members.communities?.name || '-'}</TableCell>
                      <TableCell>{contract.member_production.members.city || '-'}</TableCell>
                      <TableCell>{contract.member_production.product_type}</TableCell>
                      <TableCell>{contract.member_production.quantity} {contract.member_production.unit}</TableCell>
                      <TableCell>R$ {contract.value_per_kg?.toFixed(2) || '0,00'}</TableCell>
                      <TableCell>
                        {contract.expected_pickup_date ? format(parseISO(contract.expected_pickup_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          contract.production_delivery?.delivery_status === 'in_transit' ? 'bg-blue-100 text-blue-800' :
                          contract.production_delivery?.delivery_status === 'delivered' ? 'bg-green-100 text-green-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {contract.production_delivery?.delivery_status === 'in_transit' ? 'Em Rota' :
                           contract.production_delivery?.delivery_status === 'delivered' ? 'Entregue' :
                           contract.production_delivery?.delivery_status === 'planned' ? 'Planejada' : 'Não Informado'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedContract(contract);
                            setShowDeliveryModal(true);
                          }}
                        >
                          <MapPin className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
<TablePagination {...pgTransit} />

              {inTransitContracts.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Truck className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>{noContracts ? 'A lista não foi carregada' : 'Nenhum contrato em rota encontrado'}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle className="flex items-center space-x-2">
                  <Package className="h-5 w-5" />
                  <span>Produtos Cadastrados</span>
                </CardTitle>
                <Button
                  onClick={() => {
                    setEditingProduct(null);
                    setShowProductModal(true);
                  }}
                  className="flex items-center space-x-2"
                >
                  <Plus className="h-4 w-4" />
                  <span>Novo Produto</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pgProducts.items.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell>{product.category || '-'}</TableCell>
                      <TableCell>{product.unit}</TableCell>
                      <TableCell className="max-w-xs truncate">{product.description || '-'}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          product.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                          {product.is_active ? 'Ativo' : 'Inativo'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingProduct(product);
                              setShowProductModal(true);
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteProduct(product.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
<TablePagination {...pgProducts} />
              
              {products.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Nenhum produto cadastrado</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle className="flex items-center space-x-2">
                  <Tag className="h-5 w-5" />
                  <span>Categorias de Produtos</span>
                </CardTitle>
                <Button
                  onClick={() => {
                    setEditingCategory(null);
                    setShowCategoryModal(true);
                  }}
                  className="flex items-center space-x-2"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nova Categoria</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell className="font-medium">{category.name}</TableCell>
                      <TableCell className="max-w-xs truncate">{category.description || '-'}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          category.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                          {category.is_active ? 'Ativa' : 'Inativa'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingCategory(category);
                              setShowCategoryModal(true);
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteCategory(category.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              
              {categories.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Tag className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Nenhuma categoria cadastrada</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center space-x-2">
                  <Package className="h-5 w-5" />
                  <span>Todas as Produções</span>
                </CardTitle>
                <Link to="/production/reconciliacao">
                  <Button variant="outline" size="sm" className="text-orange-700 border-orange-300 hover:bg-orange-50">
                    <AlertTriangle className="h-4 w-4 mr-1" /> Reconciliar órfãs
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Membro</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Data Produção</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProductions.map((production) => {
                    const isOrphan = production.status === 'accepted' && !linkedProductionIds.has(production.id);
                    return (
                    <TableRow key={production.id}>
                      <TableCell className="font-medium">{production.member_name}</TableCell>
                      <TableCell>{production.product_type}</TableCell>
                      <TableCell>{production.quantity} {production.unit}</TableCell>
                      <TableCell>
                        {production.production_date ? format(parseISO(production.production_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(production.status)}`}>
                            {getStatusText(production.status)}
                          </span>
                          {isOrphan && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-orange-100 text-orange-800 border border-orange-300">
                              <AlertTriangle className="h-3 w-3" /> Sem contrato
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          {isOrphan && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => { setProductionToLink(production); setShowLinkModal(true); }}
                              className="text-orange-700 border-orange-300 hover:bg-orange-50"
                              title="Vincular a um contrato"
                            >
                              <Link2 className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(production)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(production.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AcceptProductionModal
        isOpen={showAcceptModal}
        onClose={() => {
          setShowAcceptModal(false);
          setSelectedProduction(null);
        }}
        onAccept={handleAcceptProduction}
        production={selectedProduction}
        isLoading={isLoading}
      />

      <DeliveryModal
        isOpen={showDeliveryModal}
        onClose={() => {
          setShowDeliveryModal(false);
          setSelectedContract(null);
        }}
        onSubmit={handleDeliveryUpdate}
        contract={selectedContract}
        isLoading={isLoading}
      />

      <ProductModal
        isOpen={showProductModal}
        onClose={() => {
          setShowProductModal(false);
          setEditingProduct(null);
        }}
        onSubmit={handleProductSubmit}
        product={editingProduct}
        categories={categories}
        isLoading={isLoading}
      />

      <CategoryModal
        isOpen={showCategoryModal}
        onClose={() => {
          setShowCategoryModal(false);
          setEditingCategory(null);
        }}
        onSubmit={handleCategorySubmit}
        category={editingCategory}
        isLoading={isLoading}
      />

      <LinkProductionToContractModal
        isOpen={showLinkModal}
        onClose={() => { setShowLinkModal(false); setProductionToLink(null); }}
        production={productionToLink}
        organizationId={organizationId}
        onLinked={() => { fetchProductionLinks(); fetchProductions(); }}
      />
    </div>
  );
};

export default Production;
