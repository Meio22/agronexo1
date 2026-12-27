
import React, { useState, useEffect } from 'react';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Package, FileText, Calendar, DollarSign, Plus, Edit, Trash2, Unlink, Receipt } from 'lucide-react';


import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { Contract, ContractProduct, MemberProduction, Member } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ClientStockReadOnly from '@/components/contracts/ClientStockReadOnly';
import ContractClientAppTab from '@/components/contracts/ContractClientAppTab';
import ContractDeliveriesTab from '@/components/contracts/ContractDeliveriesTab';
import ContractProductsModal from '@/components/ContractProductsModal';
import { ContractFileUpload } from '@/components/ContractFileUpload';
import { VendaEtapas } from '@/components/contracts/VendaEtapas';
import { VendaFormDialog } from '@/components/contracts/VendaFormDialog';
import { StatusPill } from '@/components/ui/StatusPill';
import { useItensVenda } from '@/hooks/useVendas';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { canalDe, dataBR, firmada, situacao, type Venda } from '@/lib/vendas';

interface ProductionLink {
  id: string;
  linked_quantity: number;
  created_at: string;
  delivered_at?: string | null;
  source_member_name?: string | null;
  delivery_route_out_id?: string | null;
  member_production?: {
    id: string;
    product_type: string;
    quantity: number;
    unit: string;
    production_date: string;
    quality_grade: string;
    member_name: string;
  } | null;
}

interface ContractProductWithLinks extends ContractProduct {
  production_links: ProductionLink[];
}

const ContractDetails = () => {
  const { id } = useParams<{ id: string }>();
  const organizationId = useOrganizationId();
  const navigate = useNavigate();
  const [contract, setContract] = useState<Venda | null>(null);
  const [products, setProducts] = useState<ContractProductWithLinks[]>([]);
  const [productions, setProductions] = useState<(MemberProduction & { member: { name: string; email: string } })[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedProduction, setSelectedProduction] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [linkQuantity, setLinkQuantity] = useState<string>('');
  const [editando, setEditando] = useState(false);
  const [produtores, setProdutores] = useState(false);
  const queryClient = useQueryClient();
  const { data: itensVenda } = useItensVenda(id);
  const { data: cliente } = useQuery({
    queryKey: ['venda', 'cliente', contract?.cliente_id],
    enabled: !!contract?.cliente_id,
    queryFn: async () => {
      const { data, error } = await supabase.from('nfe_destinatarios').select('nome').eq('id', contract!.cliente_id!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { toast } = useToast();


  useEffect(() => {
    if (id) {
      fetchContractDetails();
      fetchAvailableProductions();
    }
  }, [id]);

  const fetchContractDetails = async (aoFundo = false) => {
    try {
      if (!aoFundo) setIsLoading(true);
      
      // Buscar dados do contrato
      const { data: contractData, error: contractError } = await supabase
        .from('contracts')
        .select('*')
        .eq('id', id)
        .single();

      if (contractError) throw contractError;
      setContract(contractData);

      // Buscar produtos do contrato com suas vinculações
      const { data: productsData, error: productsError } = await supabase
        .from('contract_products')
        .select(`
          *,
          production_contract_links(
            id,
            linked_quantity,
            created_at,
            delivered_at,
            source_member_name,
            delivery_route_out_id,
            member_production(
              id,
              product_type,
              quantity,
              unit,
              production_date,
              quality_grade,
              members(name)
            )
          )
        `)
        .eq('contract_id', id)
        .order('created_at', { ascending: false });

      if (productsError) throw productsError;
      
      const productsWithLinks = (productsData || []).map(product => ({
        ...product,
        production_links: product.production_contract_links?.map((link: any) => ({
          ...link,
          member_production: link.member_production
            ? {
                ...link.member_production,
                member_name: link.member_production.members?.name,
              }
            : null,
        })) || []
      }));

      
      setProducts(productsWithLinks);

    } catch (error) {
      console.error('Erro ao carregar detalhes do contrato:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os detalhes do contrato",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const guardarArquivo = async (caminho: string | null) => {
    const { error } = await supabase.from('contracts').update({ contract_file_path: caminho }).eq('id', id);
    if (error) toast({ title: 'O arquivo não ficou ligado à venda', description: error.message, variant: 'destructive' });
    void fetchContractDetails(true);
  };

  const fetchAvailableProductions = async () => {
    try {
      const { data, error } = await supabase
        .from('member_production')
        .select(`
          *,
          member:members(name, email)
        `)
        .eq('status', 'accepted')
        .gt('quantity', 0)
        .order('production_date', { ascending: false });

      if (error) throw error;
      setProductions(data || []);
    } catch (error) {
      console.error('Erro ao carregar produções:', error);
    }
  };

  const handleLinkProduction = async () => {
    if (!selectedProduction || !selectedProduct || !linkQuantity) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos",
        variant: "destructive"
      });
      return;
    }

    try {
      const { error } = await supabase
        .from('production_contract_links')
        .insert([{
          production_id: selectedProduction,
          contract_product_id: selectedProduct,
          linked_quantity: parseFloat(linkQuantity),
          organization_id: organizationId
        }]);

      if (error) throw error;
      
      toast({
        title: "Sucesso",
        description: "Produção vinculada ao contrato com sucesso!"
      });
      
      setShowLinkModal(false);
      setSelectedProduction('');
      setSelectedProduct('');
      setLinkQuantity('');
      fetchContractDetails();
      
    } catch (error) {
      console.error('Erro ao vincular produção:', error);
      toast({
        title: "Erro",
        description: "Não foi possível vincular a produção",
        variant: "destructive"
      });
    }
  };

  const handleUnlinkProduction = async (linkId: string) => {
    if (!confirm('Tem certeza que deseja desvincular esta produção?')) return;

    try {
      const { error } = await supabase
        .from('production_contract_links')
        .delete()
        .eq('id', linkId);

      if (error) throw error;
      
      toast({
        title: "Sucesso",
        description: "Produção desvinculada com sucesso!"
      });
      
      fetchContractDetails();
    } catch (error) {
      console.error('Erro ao desvincular produção:', error);
      toast({
        title: "Erro",
        description: "Não foi possível desvincular a produção",
        variant: "destructive"
      });
    }
  };

  const getSelectedProductData = () => {
    return products.find(p => p.id === selectedProduct);
  };

  const getSelectedProductionData = () => {
    return productions.find(p => p.id === selectedProduction);
  };

  const getMaxLinkQuantity = () => {
    const productData = getSelectedProductData();
    const productionData = getSelectedProductionData();
    
    if (!productData || !productionData) return 0;
    
    const availableInContract = productData.quantity - (productData.used_quantity || 0);
    const availableInProduction = productionData.quantity;
    
    return Math.min(availableInContract, availableInProduction);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Carregando detalhes do contrato...</p>
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold mb-4">Contrato não encontrado</h2>
        <Link to="/contracts">
          <Button>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar para Contratos
          </Button>
        </Link>
      </div>
    );
  }

  const totalContractValue = products.reduce((sum, product) => sum + (product.total_value || 0), 0);

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-4">
            <Link to="/contracts">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">{contract.name}</h1>
              <p className="text-gray-600">{cliente?.nome || 'Cliente não informado'} · {canalDe(contract)} · {contract.forma}{contract.numero && ` ${contract.numero}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="gap-2" disabled={!itensVenda} onClick={() => setEditando(true)}>
              <Edit className="h-4 w-4" />
              Editar venda
            </Button>
            {firmada(contract) && <><Button variant="outline" className="gap-2" onClick={() => navigate('/nfe?tab=emit')}>
              <Receipt className="h-4 w-4" />
              Emitir NFe
            </Button>
            <Dialog open={showLinkModal} onOpenChange={setShowLinkModal}>
              <DialogTrigger asChild>
                <Button className="flex items-center space-x-2">
                  <Plus className="h-4 w-4" />
                  <span>Vincular Produção</span>
                </Button>
              </DialogTrigger>

            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Vincular Produção ao Contrato</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="product">Produto do Contrato</Label>
                  <Select value={selectedProduct} onValueChange={setSelectedProduct}>
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha um produto" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((product) => (
                        <SelectItem key={product.id} value={product.id}>
                          {product.product_type} - Disponível: {product.quantity - (product.used_quantity || 0)} {product.unit}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="production">Selecionar Produção</Label>
                  <Select value={selectedProduction} onValueChange={setSelectedProduction}>
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha uma produção" />
                    </SelectTrigger>
                    <SelectContent>
                      {productions
                        .filter(production => {
                          const selectedProductData = getSelectedProductData();
                          return selectedProductData ? production.product_type === selectedProductData.product_type : true;
                        })
                        .map((production) => (
                          <SelectItem key={production.id} value={production.id}>
                            {production.member.name} - {production.product_type} ({production.quantity} {production.unit})
                          </SelectItem>
                        ))
                      }
                    </SelectContent>
                  </Select>
                </div>
                
                <div>
                  <Label htmlFor="quantity">Quantidade a Vincular</Label>
                  <Input
                    id="quantity"
                    type="number"
                    step="0.01"
                    max={getMaxLinkQuantity()}
                    value={linkQuantity}
                    onChange={(e) => setLinkQuantity(e.target.value)}
                    placeholder={`Máximo: ${getMaxLinkQuantity()}`}
                  />
                  {selectedProduct && selectedProduction && (
                    <p className="text-sm text-gray-600 mt-1">
                      Máximo possível: {getMaxLinkQuantity()} {getSelectedProductData()?.unit}
                    </p>
                  )}
                </div>
                
                <div className="flex justify-end space-x-2">
                  <Button variant="outline" onClick={() => setShowLinkModal(false)}>
                    Cancelar
                  </Button>
                  <Button onClick={handleLinkProduction}>
                    Vincular
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog></>}
        </div>
        </div>

        <VendaEtapas key={contract.etapa + contract.forma} venda={contract} onChanged={() => void fetchContractDetails(true)} onProdutores={() => setProdutores(true)} />
        {organizationId && (
          <VendaFormDialog open={editando} onOpenChange={setEditando} organizationId={organizationId} venda={itensVenda ? { venda: contract, itens: itensVenda } : null}
            onSaved={() => { setEditando(false); toast({ title: 'Venda salva' }); void fetchContractDetails(true); }} />
        )}
        {produtores && <ContractProductsModal isOpen onClose={() => { setProdutores(false); void queryClient.invalidateQueries({ queryKey: ['venda-itens', id] }); void fetchContractDetails(true); }} contract={contract as Contract} />}

        {/* Informações Gerais do Contrato */}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <FileText className="h-5 w-5" />
              <span>Informações Gerais</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500">Canal</p>
                <p className="text-lg font-semibold">{canalDe(contract)}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Status</p>
                <StatusPill tone={situacao(contract).tone}>{situacao(contract).texto}</StatusPill>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Período</p>
                {contract.start_date && contract.end_date ? (
                  <div>
                    <p className="font-medium">{dataBR(contract.start_date)}</p>
                    <p className="text-sm text-gray-600">até {dataBR(contract.end_date)}</p>
                  </div>
                ) : (
                  <p>-</p>
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Valor Total</p>
                <p className="text-lg font-semibold text-green-600">
                  R$ {totalContractValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                {contract.total_value != null && Math.abs(Number(contract.total_value) - totalContractValue) > 0.005 && <p className="text-sm text-muted-foreground">No documento: R$ {Number(contract.total_value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>}
              </div>
            </div>
            
            {contract.description && (
              <div className="mt-4">
                <p className="text-sm font-medium text-gray-500">Descrição</p>
                <p className="mt-1">{contract.description}</p>
              </div>
            )}
            
            {firmada(contract) && (
              <div className="mt-4 max-w-md">
                <ContractFileUpload contractId={contract.id} currentFilePath={contract.contract_file_path ?? undefined} onFileUploaded={(f) => void guardarArquivo(f)} onFileDeleted={() => void guardarArquivo(null)} />
              </div>
            )}
          </CardContent>
        </Card>

        {firmada(contract) && <Tabs defaultValue="produtos">
          <TabsList>
            <TabsTrigger value="produtos">Produtos e Produções</TabsTrigger>
            <TabsTrigger value="entregas">Entregas</TabsTrigger>
            <TabsTrigger value="cliente">App do Cliente</TabsTrigger>
            <TabsTrigger value="estoque-cliente">Estoque do cliente</TabsTrigger>
          </TabsList>

          <TabsContent value="produtos" className="mt-6">
        {/* Produtos do Contrato com Produções Vinculadas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Package className="h-5 w-5" />
              <span>Produtos e Produções Vinculadas</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {products.map((product) => (
              <div key={product.id} className="mb-8 last:mb-0">
                <div className="bg-gray-50 p-4 rounded-lg mb-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-sm font-medium text-gray-500">Produto</p>
                      <p className="font-semibold">{product.product_type}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Quantidade Total</p>
                      <p>{product.quantity} {product.unit}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Quantidade Utilizada</p>
                      <p className="text-orange-600">{product.used_quantity || 0} {product.unit}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Disponível</p>
                      <p className="text-green-600">{product.quantity - (product.used_quantity || 0)} {product.unit}</p>
                    </div>
                  </div>
                  <div className="mt-2">
                    <p className="text-sm font-medium text-gray-500">Valor Total do Produto</p>
                    <p className="text-lg font-semibold text-green-600">
                      R$ {(product.total_value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                {product.production_links.length > 0 ? (
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Produtor</TableHead>
                          <TableHead>Data Produção</TableHead>
                          <TableHead>Qualidade</TableHead>
                          <TableHead>Quant. Vinculada</TableHead>
                          <TableHead>Data Vinculação</TableHead>
                          <TableHead>Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {product.production_links.map((link) => (
                          <TableRow key={link.id}>
                            <TableCell className="font-medium">
                              {link.member_production?.member_name || link.source_member_name || '—'}
                            </TableCell>
                            <TableCell>
                              {link.delivered_at || link.member_production?.production_date
                                ? new Date(
                                    (link.delivered_at || link.member_production!.production_date) + 'T00:00:00',
                                  ).toLocaleDateString('pt-BR')
                                : '—'}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {link.member_production?.quality_grade || (link.delivery_route_out_id ? 'Rota' : '—')}
                              </Badge>
                            </TableCell>
                            <TableCell>{link.linked_quantity} {link.member_production?.unit || product.unit}</TableCell>
                            <TableCell>{new Date(link.created_at).toLocaleDateString('pt-BR')}</TableCell>

                            <TableCell>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleUnlinkProduction(link.id)}
                                className="text-red-600"
                              >
                                <Unlink className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500 border rounded-lg">
                    Nenhuma produção vinculada a este produto
                  </div>
                )}
              </div>
            ))}
            
            {products.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                Nenhum produto encontrado para este contrato
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="entregas" className="mt-6">
            <ContractDeliveriesTab products={products as any} contractName={contract?.name} />
          </TabsContent>

          <TabsContent value="estoque-cliente" className="mt-6">{id && <ClientStockReadOnly contractId={id} />}</TabsContent>
          <TabsContent value="cliente" className="mt-6">
            {id && <ContractClientAppTab contractId={id} />}
          </TabsContent>
        </Tabs>}
      </div>

    </div>
  );
};

export default ContractDetails;
