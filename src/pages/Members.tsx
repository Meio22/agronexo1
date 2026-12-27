import { usePagination } from '@/hooks/usePagination';
import { useLocation } from 'react-router-dom';
import { normalizeProductName } from '@/utils/productKey';
import { TablePagination } from '@/components/ui/TablePagination';
import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PendingProfileUpdates from '@/components/members/PendingProfileUpdates';
import { Input } from '@/components/ui/input';
import { Plus, Edit, Trash2, Search, FileText, User, AlertTriangle, Eye, MapPin, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Member } from '@/types';
import { useOrganizationQuery } from '@/hooks/useOrganizationId';
import MemberFormWizard from '@/components/MemberFormWizard';
import MemberDetailsModal from '@/components/MemberDetailsModal';
import ExportButtons from '@/components/ExportButtons';
import MembersMap from '@/components/MembersMap';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { formatDateBR } from '@/utils/dateUtils';
import { useMemberExtras } from '@/hooks/useMemberExtras';
import { fetchAll } from '@/lib/fetchAll';
import { ImportMembersDialog } from '@/components/import/ImportMembersDialog';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { KpiCard } from '@/components/ui/KpiCard';
import { LoadError } from '@/components/ui/LoadError';
import { StatusPill } from '@/components/ui/StatusPill';
import { ColumnSelectFilter, ColumnTextFilter } from '@/components/ui/ColumnFilter';
import {
  APP_LABELS, AREA_RANGES, CAF_TO_FIX, EMPTY_FILTERS, NONE, POSSESSION_LABELS, appStatus, areaText, cafStatus,
  matchesFilters, possessionKey, possessionLabel, type AppCode, type MemberFilters,
} from '@/lib/memberList';

interface MemberOrg {
  id: string;
  name: string;
}

const Members = () => {
  const { organizationId, loading: orgLoading } = useOrganizationQuery();
  const [members, setMembers] = useState<Member[]>([]);
  const [membersFailed, setMembersFailed] = useState(false);
  const [filters, setFilters] = useState<MemberFilters>(() => {
    // Atalhos dos alertas: /members?caf=regularizar e /members?produto=nenhum
    const q = new URLSearchParams(window.location.search);
    return { ...EMPTY_FILTERS, caf: q.get('caf') === CAF_TO_FIX ? CAF_TO_FIX : '', product: q.get('produto') === 'nenhum' ? NONE : '' };
  });
  const { extras, failed: extrasFailed, refetch: refetchExtras } = useMemberExtras(organizationId);
  const today = todaySaoPaulo();
  const [showImport, setShowImport] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  // Vindo da busca geral ou dos resumos: /members?busca=nome e /members?produto=nome
  const { search } = useLocation();
  useEffect(() => {
    const q = new URLSearchParams(search), busca = q.get('busca'), produto = q.get('produto');
    if (busca) { setSearchTerm(busca); setActiveTab('all'); setFilters(EMPTY_FILTERS); }
    else if (produto && produto !== 'nenhum') { setSearchTerm(''); setActiveTab('active'); setFilters({ ...EMPTY_FILTERS, product: produto }); }
  }, [search]);
  // O nome no filtro precisa ser igual ao da lista de produção, que pode ter outra grafia
  useEffect(() => {
    if (!extras || !filters.product || filters.product === NONE) return;
    const alvo = normalizeProductName(filters.product), nome = [...extras.products.values()].flat().find((n) => normalizeProductName(n) === alvo);
    if (nome && nome !== filters.product) setFilters((f) => ({ ...f, product: nome }));
  }, [extras, filters.product]);
  const [showForm, setShowForm] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('active');
  const [activeOrgFilter, setActiveOrgFilter] = useState('all');
  const [memberOrgs, setMemberOrgs] = useState<MemberOrg[]>([]);
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<string[]>([]);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (organizationId) {
      fetchMembers();
      fetchMemberOrgs();
    }
  }, [organizationId]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((m) => {
      if ((activeTab === 'active' || activeTab === 'inactive') && m.status !== activeTab) return false;
      if (activeTab === 'active' && activeOrgFilter !== 'all' &&
        (activeOrgFilter === 'sem-org' ? !!m.organization_ref_id : m.organization_ref_id !== activeOrgFilter)) return false;
      if (q && ![m.name, m.email, m.cpf, m.phone].some((v) => v?.toLowerCase().includes(q))) return false;
      return matchesFilters(m, extras, filters, today);
    });
  }, [members, searchTerm, activeTab, activeOrgFilter, extras, filters, today]);

  const fetchMemberOrgs = async () => {
    if (!organizationId) return;
    try {
      const { data, error } = await supabase
        .from('member_organizations')
        .select('id, name')
        .eq('organization_id', organizationId)
        .order('name');
      if (error) throw error;
      setMemberOrgs(data || []);
    } catch (error) {
      console.error('Error fetching member organizations:', error);
    }
  };

  const fetchMembers = async () => {
    if (!organizationId) return;
    
    try {
      setMembers(await fetchAll<Member>((from, to) => supabase
        .from('members')
        .select('*, communities(name), projects(name)')
        .eq('organization_id', organizationId)
        .order('name').order('id')
        .range(from, to)));
      setMembersFailed(false);
    } catch (error) {
      console.error('Error fetching members:', error);
      setMembersFailed(true);
    }
  };

  const checkMemberDependencies = async (memberId: string) => {
    const dependencies = [];
    
    try {
      // Check cash_inflows
      const { data: inflows, error: inflowsError } = await supabase
        .from('cash_inflows')
        .select('id')
        .eq('member_id', memberId)
        .limit(1);
      
      if (inflowsError) throw inflowsError;
      if (inflows && inflows.length > 0) {
        dependencies.push('Entradas de Caixa');
      }

      // Check member_production
      const { data: productions, error: productionsError } = await supabase
        .from('member_production')
        .select('id')
        .eq('member_id', memberId)
        .limit(1);
      
      if (productionsError) throw productionsError;
      if (productions && productions.length > 0) {
        dependencies.push('Produções');
      }

      // Check crops
      const { data: crops, error: cropsError } = await supabase
        .from('crops')
        .select('id')
        .eq('member_id', memberId)
        .limit(1);
      
      if (cropsError) throw cropsError;
      if (crops && crops.length > 0) {
        dependencies.push('Cultivos');
      }

      // Check member_payments
      const { data: payments, error: paymentsError } = await supabase
        .from('member_payments')
        .select('id')
        .eq('member_id', memberId)
        .limit(1);
      
      if (paymentsError) throw paymentsError;
      if (payments && payments.length > 0) {
        dependencies.push('Pagamentos');
      }

      // Check cooperative_participation
      const { data: participation, error: participationError } = await supabase
        .from('cooperative_participation')
        .select('id')
        .eq('member_id', memberId)
        .limit(1);
      
      if (participationError) throw participationError;
      if (participation && participation.length > 0) {
        dependencies.push('Participação Cooperativa');
      }

    } catch (error) {
      console.error('Error checking dependencies:', error);
    }

    return dependencies;
  };

  const handleDeleteClick = async (member: Member) => {
    const dependencies = await checkMemberDependencies(member.id);
    setMemberToDelete(member);
    setDeleteDependencies(dependencies);
  };

  const handleDelete = async () => {
    if (!memberToDelete) return;

    // If there are dependencies, only deactivate the member
    if (deleteDependencies.length > 0) {
      try {
        const { error } = await supabase
          .from('members')
          .update({ status: 'inactive' })
          .eq('id', memberToDelete.id);

        if (error) throw error;
        
        toast({
          title: 'Sucesso',
          description: 'Membro desativado com sucesso. O membro não pode ser excluído devido a registros vinculados.'
        });
        fetchMembers();
      } catch (error) {
        console.error('Error deactivating member:', error);
        toast({
          title: 'Erro',
          description: 'Erro ao desativar membro',
          variant: 'destructive'
        });
      }
    } else {
      // If no dependencies, actually delete the member
      try {
        const { error } = await supabase
          .from('members')
          .delete()
          .eq('id', memberToDelete.id);

        if (error) throw error;
        
        toast({
          title: 'Sucesso',
          description: 'Membro excluído com sucesso'
        });
        fetchMembers();
      } catch (error) {
        console.error('Error deleting member:', error);
        toast({
          title: 'Erro',
          description: 'Erro ao excluir membro',
          variant: 'destructive'
        });
      }
    }

    setMemberToDelete(null);
    setDeleteDependencies([]);
  };

  const handleEdit = async (member: Member) => {
    // Load related data for editing
    const memberId = member.id;
    
    // Load land info, spouse, dependents in parallel
    const [landRes, spouseRes, dependentsRes, coopRes] = await Promise.all([
      supabase.from('land_information').select('*').eq('member_id', memberId).single(),
      supabase.from('member_spouses').select('*').eq('member_id', memberId).single(),
      supabase.from('member_dependents').select('*').eq('member_id', memberId).order('created_at'),
      supabase.from('cooperative_participation').select('*').eq('member_id', memberId).maybeSingle(),
    ]);

    const enrichedMember: any = { ...member };
    
    if (landRes.data) {
      enrichedMember._landInfo = landRes.data;
    }
    if (spouseRes.data) {
      enrichedMember._spouseInfo = spouseRes.data;
    }
    if (dependentsRes.data) {
      enrichedMember._dependents = dependentsRes.data;
    }
    if (coopRes.data) {
      enrichedMember._cooperativeInfo = coopRes.data;
    }

    setEditingMember(enrichedMember);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingMember(null);
  };

  const handleSubmit = async (memberData: any) => {
    setIsLoading(true);
    try {
      console.log('Processing member data:', memberData);
      
      // Separate member data from related data
      const {
        // Land information fields
        productive_area,
        area_unit,
        property_location,
        property_registration_number,
        land_regularization_certificate,
        possession_type,
        property_sketch,
        geographical_coordinates,
        total_area,
        cultivated_area,
        economic_activity,
        land_owner_caf_cpf,
        property_name,
        location_area,
        
        // Cooperative participation fields
        quota_value,
        total_installments,
        payment_start_date,
        payment_proof_path,
        payment_proof_file_path,
        
        // Documents
        documents,
        
        // Spouse fields
        spouse_name,
        spouse_cpf,
        spouse_rg,
        spouse_birth_date,
        spouse_phone,
        spouse_mother_name,
        
        // Dependents
        dependents,
        
        // Remove payment_proof from member data
        payment_proof,
        
        // Member data (rest of the fields)
        ...memberOnlyData
      } = memberData;

      let memberId = memberOnlyData.id;

      // Antes da migração da validade da CAF a coluna não existe: sem data preenchida, não a envia
      if (!memberOnlyData.caf_valid_until && !members.some((m) => 'caf_valid_until' in m)) {
        delete memberOnlyData.caf_valid_until;
      }

      if (editingMember) {
        // Update existing member - clean up empty strings to null
        const { id, ...updateData } = memberOnlyData;
        Object.keys(updateData).forEach(key => {
          if (updateData[key] === '') {
            updateData[key] = null;
          }
        });
        
        console.log('Updating member with data:', updateData);
        const { error } = await supabase
          .from('members')
          .update(updateData)
          .eq('id', editingMember.id);

        if (error) {
          console.error('Supabase error updating member:', error);
          console.error('Error details:', JSON.stringify(error, null, 2));
          
          if (error.code === '23505' && error.message.includes('members_cpf_key')) {
            throw new Error('Este CPF já está cadastrado no sistema.');
          } else if (error.code === '23505' && error.message.includes('members_email_key')) {
            throw new Error('Este email já está cadastrado no sistema.');
          }
          
          throw error;
        }
        memberId = editingMember.id;
      } else {
        // Create new member - remove id field to let database auto-generate it
        const { id, ...newMemberData } = memberOnlyData;
        
        // Clean up empty strings to null for nullable fields
        Object.keys(newMemberData).forEach(key => {
          if (newMemberData[key] === '') {
            newMemberData[key] = null;
          }
        });

        // Add organization_id for RLS policy
        newMemberData.organization_id = organizationId;
        
        console.log('Creating new member with data:', newMemberData);
        const { data, error } = await supabase
          .from('members')
          .insert([newMemberData])
          .select()
          .single();

        if (error) {
          console.error('Supabase error creating member:', error);
          console.error('Error details:', JSON.stringify(error, null, 2));
          
          // Handle specific error types
          if (error.code === '23505' && error.message.includes('members_cpf_key')) {
            throw new Error('Este CPF já está cadastrado no sistema. Verifique se o membro já existe.');
          } else if (error.code === '23505' && error.message.includes('members_email_key')) {
            throw new Error('Este email já está cadastrado no sistema. Verifique se o membro já existe.');
          }
          
          throw error;
        }
        memberId = data.id;
      }

      // Handle land information if provided
      if (productive_area || area_unit || property_location || property_registration_number || 
          land_regularization_certificate || possession_type || property_sketch || geographical_coordinates ||
          total_area || cultivated_area || economic_activity || land_owner_caf_cpf || property_name || location_area) {
        
        const landData: any = {
          member_id: memberId,
          productive_area: productive_area || null,
          area_unit: area_unit || 'hectares',
          property_location: property_location || null,
          property_registration_number: property_registration_number || null,
          land_regularization_certificate: land_regularization_certificate || null,
          possession_type: possession_type || null,
          property_sketch: property_sketch || null,
          geographical_coordinates: geographical_coordinates || null,
          total_area: total_area || null,
          cultivated_area: cultivated_area || null,
          economic_activity: economic_activity || null,
          land_owner_caf_cpf: land_owner_caf_cpf || null,
          property_name: property_name || null,
          location_area: location_area || null,
          organization_id: organizationId,
        };

        const { data: existingLand } = await supabase.from('land_information').select('id').eq('member_id', memberId).single();

        if (existingLand) {
          const { error: landError } = await supabase.from('land_information').update(landData).eq('member_id', memberId);
          if (landError) console.error('Error updating land information:', landError);
        } else {
          const { error: landError } = await supabase.from('land_information').insert([landData]);
          if (landError) console.error('Error creating land information:', landError);
        }
      }

      // Handle spouse information
      const hasSpouseData = spouse_name || spouse_cpf || spouse_rg || spouse_birth_date || spouse_phone || spouse_mother_name;
      const showSpouse = memberOnlyData.marital_status === 'casado' || memberOnlyData.marital_status === 'uniao_estavel';
      
      if (showSpouse && hasSpouseData) {
        const spouseData: any = {
          member_id: memberId,
          name: spouse_name || null,
          cpf: spouse_cpf || null,
          rg: spouse_rg || null,
          birth_date: spouse_birth_date || null,
          phone: spouse_phone || null,
          mother_name: spouse_mother_name || null,
          organization_id: organizationId,
        };

        const { data: existingSpouse } = await supabase.from('member_spouses').select('id').eq('member_id', memberId).single();

        if (existingSpouse) {
          await supabase.from('member_spouses').update(spouseData).eq('member_id', memberId);
        } else {
          await supabase.from('member_spouses').insert([spouseData]);
        }
      } else if (!showSpouse) {
        // Remove spouse data if marital status changed
        await supabase.from('member_spouses').delete().eq('member_id', memberId);
      }

      // Handle dependents
      if (dependents && Array.isArray(dependents)) {
        // Delete existing dependents and re-insert
        await supabase.from('member_dependents').delete().eq('member_id', memberId);
        
        const validDependents = dependents.filter((d: any) => d.name?.trim());
        if (validDependents.length > 0) {
          const dependentRows = validDependents.map((d: any) => ({
            member_id: memberId,
            name: d.name,
            cpf: d.cpf || null,
            birth_date: d.birth_date || null,
            relationship: d.relationship || null,
            organization_id: organizationId,
          }));
          await supabase.from('member_dependents').insert(dependentRows);
        }
      }

      // Handle cooperative participation if provided
      if (quota_value || payment_start_date || payment_proof_path || payment_proof_file_path || (total_installments && parseInt(total_installments) > 1)) {
        const cooperativeData: any = {
          member_id: memberId,
          organization_id: organizationId,
          quota_value: quota_value ? parseFloat(String(quota_value)) : null,
          total_installments: total_installments ? parseInt(total_installments) : 1,
          payment_start_date: payment_start_date || null,
          payment_proof_path: payment_proof_path || null,
          payment_proof_file_path: payment_proof_file_path || null,
        };

        // Check if cooperative participation already exists
        const { data: existingCooperative } = await supabase
          .from('cooperative_participation')
          .select('id')
          .eq('member_id', memberId)
          .maybeSingle();

        if (existingCooperative) {
          const { error: cooperativeError } = await supabase
            .from('cooperative_participation')
            .update(cooperativeData)
            .eq('member_id', memberId);

          if (cooperativeError) {
            console.error('Error updating cooperative participation:', cooperativeError);
            toast({
              title: 'Erro ao salvar cota parte',
              description: cooperativeError.message,
              variant: 'destructive',
            });
          }
        } else {
          const { error: cooperativeError } = await supabase
            .from('cooperative_participation')
            .insert([cooperativeData]);

          if (cooperativeError) {
            console.error('Error creating cooperative participation:', cooperativeError);
            toast({
              title: 'Erro ao salvar cota parte',
              description: cooperativeError.message,
              variant: 'destructive',
            });
          }
        }
      }

      // Handle documents if provided
      if (documents && documents.length > 0) {
        for (const doc of documents) {
          const documentData = {
            member_id: memberId,
            document_type: doc.type,
            document_name: doc.name,
            file_path: doc.filePath || null,
            status: doc.status || 'pendente',
            organization_id: organizationId,
          };

          const { error: docError } = await supabase
            .from('member_documents')
            .insert([documentData]);

          if (docError) {
            console.error('Error creating document:', docError);
            toast({
              title: 'Erro ao salvar documento',
              description: `${doc.name}: ${docError.message}`,
              variant: 'destructive',
            });
          }
        }
      }

      toast({
        title: 'Sucesso',
        description: editingMember ? 'Membro atualizado com sucesso' : 'Membro cadastrado com sucesso'
      });

      fetchMembers();
      refetchExtras();
      setShowForm(false);
      setEditingMember(null);
    } catch (error) {
      console.error('Error saving member:', error);
      
      let errorMessage = 'Erro ao salvar membro';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      if ((error as any)?.code === 'PGRST204' && String((error as any)?.message).includes('caf_valid_until')) {
        errorMessage = 'O banco ainda não tem o campo Validade da CAF. Deixe-o vazio ou peça a atualização do banco.';
      }
      
      toast({
        title: 'Erro',
        description: errorMessage,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'inactive': return 'bg-red-100 text-red-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return 'Ativo';
      case 'inactive': return 'Inativo';
      case 'pending': return 'Pendente';
      default: return status;
    }
  };

  const handleViewDetails = (member: Member) => {
    setSelectedMember(member);
    setShowDetailsModal(true);
  };

  const pgMembers = usePagination(filteredMembers);

  if (showForm) {
    return (
      <div className="flex justify-center">
        <MemberFormWizard
          member={editingMember}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
          isLoading={isLoading}
        />
      </div>
    );
  }

  const activeMembers = members.filter(m => m.status === 'active');
  const inactiveMembers = members.filter(m => m.status === 'inactive');

  const setFilter = (key: keyof MemberFilters) => (value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = !!searchTerm || Object.values(filters).some(Boolean);
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setSearchTerm(''); };

  // O número do indicador é o da lista que ele abre: membros ativos, sem outros filtros
  // Sem a lista, um zero pareceria dado real
  const noMembers = membersFailed && members.length === 0;
  const kpi = (filter: Partial<MemberFilters>) => {
    const target = { ...EMPTY_FILTERS, ...filter };
    return {
      value: noMembers ? '?' : activeMembers.filter((m) => matchesFilters(m, extras, target, today)).length,
      disabled: noMembers,
      active: activeTab === 'active' && activeOrgFilter === 'all' && !searchTerm &&
        (Object.keys(target) as (keyof MemberFilters)[]).every((k) => target[k] === filters[k]),
      onClick: () => { setActiveTab('active'); setActiveOrgFilter('all'); setSearchTerm(''); setFilters(target); },
    };
  };

  const sorted = (values: (string | null | undefined)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const projectOptions = sorted(members.map((m) => m.projects?.name)).map((n): [string, string] => [n, n]);
  const productOptions = sorted([...(extras?.products.values() ?? [])].flat()).map((n): [string, string] => [n, n]);
  // Inclui valores digitados no app que não estão na lista padrão
  const possessionOptions = Object.entries({
    ...Object.fromEntries([...(extras?.land.values() ?? [])].filter((l) => l.possession_type?.trim())
      .map((l) => [possessionKey(l.possession_type), possessionLabel(l.possession_type)])),
    ...POSSESSION_LABELS,
  });
  const pending = extrasFailed ? '?' : '…';

  const renderMembersTable = (_membersList: Member[]) => (
    <>
    {hasFilters && (
      <div className="flex items-center gap-3 pb-3 text-sm text-muted-foreground" role="status">
        <span>{filteredMembers.length} {filteredMembers.length === 1 ? 'membro encontrado' : 'membros encontrados'}</span>
        <Button variant="outline" size="sm" onClick={clearFilters}>Limpar filtros</Button>
      </div>
    )}
    <Table className="[&_td]:px-2 [&_th]:px-2">
      <TableHeader>
        <TableRow>
          <TableHead>Matrícula</TableHead>
          <TableHead>Nome e propriedade</TableHead>
          <TableHead>Contato</TableHead>
          <TableHead>Comunidade e cidade</TableHead>
          <TableHead>Projeto</TableHead>
          <TableHead>Posse</TableHead>
          <TableHead>Área cultivada</TableHead>
          <TableHead>Produz</TableHead>
          <TableHead>CAF</TableHead>
          <TableHead>App</TableHead>
          <TableHead>Data de Cadastro</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="bg-card md:sticky md:right-0">Ações</TableHead>
        </TableRow>
        <TableRow className="hover:bg-transparent [&>th]:h-auto [&>th]:px-1 [&>th]:pb-2 [&>th]:align-top">
          <TableHead><ColumnTextFilter label="matrícula" placeholder="Nº" value={filters.registration} onChange={setFilter('registration')} className="min-w-16" /></TableHead>
          <TableHead><ColumnTextFilter label="nome ou propriedade" placeholder="Nome ou propriedade" value={filters.name} onChange={setFilter('name')} className="min-w-40" /></TableHead>
          <TableHead><ColumnTextFilter label="contato" placeholder="E-mail ou telefone" value={filters.contact} onChange={setFilter('contact')} className="min-w-36" /></TableHead>
          <TableHead><ColumnTextFilter label="comunidade ou cidade" placeholder="Comunidade ou cidade" value={filters.place} onChange={setFilter('place')} className="min-w-36" /></TableHead>
          <TableHead><ColumnSelectFilter label="projeto" value={filters.project} onChange={setFilter('project')} className="min-w-28" options={[[NONE, 'Sem projeto'], ...projectOptions]} /></TableHead>
          <TableHead><ColumnSelectFilter label="posse" value={filters.possession} onChange={setFilter('possession')} className="min-w-28" options={[[NONE, 'Não informada'], ...possessionOptions]} /></TableHead>
          <TableHead><ColumnSelectFilter label="área cultivada" value={filters.area} onChange={setFilter('area')} className="min-w-28" options={[[NONE, 'Não informada'], ...Object.entries(AREA_RANGES).map(([k, r]): [string, string] => [k, r.label])]} /></TableHead>
          <TableHead><ColumnSelectFilter label="produto" value={filters.product} onChange={setFilter('product')} className="min-w-32" options={[[NONE, 'Sem produção'], ...productOptions]} /></TableHead>
          <TableHead><ColumnSelectFilter label="CAF" value={filters.caf} onChange={setFilter('caf')} className="min-w-32" options={[[CAF_TO_FIX, 'A regularizar'], ['ok', 'Ativa'], ['vence', 'Vence em 60 dias'], ['vencida', 'Vencida'], ['sem_numero', 'Sem CAF'], ['sem_validade', 'Validade não informada']]} /></TableHead>
          <TableHead><ColumnSelectFilter label="uso do app" value={filters.app} onChange={setFilter('app')} className="min-w-28" options={Object.entries(APP_LABELS)} /></TableHead>
          <TableHead />
          <TableHead>{activeTab === 'all' && <ColumnSelectFilter label="status" value={filters.status} onChange={setFilter('status')} className="min-w-24" options={[['active', 'Ativo'], ['inactive', 'Inativo'], ['pending', 'Pendente']]} />}</TableHead>
          <TableHead className="bg-card md:sticky md:right-0" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {pgMembers.items.length === 0 && (
          <TableRow>
            <TableCell colSpan={13} className="py-8 text-center text-muted-foreground">
              {noMembers ? 'A lista não foi carregada.' : hasFilters ? 'Nenhum membro com estes filtros.' : 'Nenhum membro nesta lista.'}
            </TableCell>
          </TableRow>
        )}
        {pgMembers.items.map((member) => {
          const land = extras?.land.get(member.id);
          const products = extras?.products.get(member.id) ?? [];
          const caf = cafStatus(member, today);
          const app: AppCode = appStatus(member);
          return (
          <TableRow key={member.id}>
            <TableCell className="text-muted-foreground">{member.registration_number || '-'}</TableCell>
            <TableCell className="min-w-52 font-medium">
              {member.name}
              {land?.property_name && <div className="text-xs font-normal text-muted-foreground">{land.property_name}</div>}
            </TableCell>
            <TableCell>
              {member.phone || member.whatsapp || '-'}
              {member.email && <div className="text-xs text-muted-foreground">{member.email}</div>}
            </TableCell>
            <TableCell>
              {member.communities?.name || '-'}
              {member.city && <div className="text-xs text-muted-foreground">{member.city}</div>}
            </TableCell>
            <TableCell>{member.projects?.name || '-'}</TableCell>
            <TableCell>{extras ? possessionLabel(land?.possession_type) || '-' : pending}</TableCell>
            <TableCell className="whitespace-nowrap">{extras ? areaText(land) || '-' : pending}</TableCell>
            <TableCell className="min-w-36" title={products.join(', ')}>
              {!extras ? pending : products.length === 0 ? '-' : (
                <>{products.slice(0, 2).join(', ')}{products.length > 2 && <span className="text-muted-foreground"> e mais {products.length - 2}</span>}</>
              )}
            </TableCell>
            <TableCell><StatusPill tone={caf.tone}>{caf.label}</StatusPill></TableCell>
            <TableCell><StatusPill tone={app === 'usa' ? 'ok' : app === 'criado' ? 'warn' : 'neutral'}>{APP_LABELS[app]}</StatusPill></TableCell>
            <TableCell>{formatDateBR(member.registration_date)}</TableCell>
            <TableCell>
              <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(member.status)}`}>
                {getStatusText(member.status)}
              </span>
            </TableCell>
            <TableCell className="bg-card md:sticky md:right-0">
              <div className="flex space-x-1">
                <Button variant="outline" size="sm" onClick={() => handleViewDetails(member)}>
                  <Eye className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleEdit(member)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" onClick={() => handleDeleteClick(member)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle className="flex items-center gap-2">
                        {deleteDependencies.length > 0 ? (
                          <AlertTriangle className="h-5 w-5 text-yellow-500" />
                        ) : (
                          <Trash2 className="h-5 w-5 text-destructive" />
                        )}
                        {deleteDependencies.length > 0 ? 'Desativar Membro?' : 'Excluir Membro?'}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="space-y-2">
                        {deleteDependencies.length > 0 ? (
                          <>
                            <p>Este membro não pode ser excluído pois possui registros vinculados:</p>
                            <ul className="list-disc list-inside space-y-1 text-sm">
                              {deleteDependencies.map((dep, index) => (
                                <li key={index}>{dep}</li>
                              ))}
                            </ul>
                            <p className="font-medium">O membro será desativado ao invés de excluído.</p>
                          </>
                        ) : (
                          <p>Tem certeza que deseja excluir o membro <strong>{memberToDelete?.name}</strong>? Esta ação não pode ser desfeita.</p>
                        )}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel onClick={() => { setMemberToDelete(null); setDeleteDependencies([]); }}>
                        Cancelar
                      </AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete}>
                        {deleteDependencies.length > 0 ? 'Desativar' : 'Excluir'}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </TableCell>
          </TableRow>
          );
        })}
      </TableBody>
    </Table>
<TablePagination {...pgMembers} />
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Gestão de Membros</h1>
        <div className="flex flex-wrap gap-2">
          <ExportButtons
            data={filteredMembers.map((m) => {
              const land = extras?.land.get(m.id);
              return {
                ...m,
                _propriedade: land?.property_name ?? '',
                _posse: possessionLabel(land?.possession_type),
                _area: areaText(land),
                _produz: (extras?.products.get(m.id) ?? []).join(', '),
                _caf: cafStatus(m, today).label,
                _app: APP_LABELS[appStatus(m)],
              };
            })}
            disabled={noMembers || (!extras && !extrasFailed)}
            exportOptions={{
              title: 'Relatório Completo de Membros',
              filename: `membros-completo-${new Date().toISOString().split('T')[0]}`,
              columns: [
                { header: 'Matrícula', dataKey: 'registration_number', width: 10 },
                { header: 'Nome', dataKey: 'name', width: 25 },
                { header: 'CPF', dataKey: 'cpf', width: 15 },
                { header: 'RG', dataKey: 'rg', width: 15 },
                { header: 'Data de Nascimento', dataKey: 'birth_date', width: 15 },
                  { header: 'Nome da Mãe', dataKey: 'mother_name', width: 25 },
                  { header: 'Estado Civil', dataKey: 'marital_status', width: 15 },
                  { header: 'Email', dataKey: 'email', width: 25 },
                  { header: 'Telefone', dataKey: 'phone', width: 15 },
                  { header: 'WhatsApp', dataKey: 'whatsapp', width: 15 },
                  { header: 'Endereço', dataKey: 'street', width: 30 },
                  { header: 'Número', dataKey: 'number', width: 10 },
                  { header: 'Bairro', dataKey: 'neighborhood', width: 20 },
                  { header: 'Cidade', dataKey: 'city', width: 20 },
                  { header: 'Estado', dataKey: 'state', width: 10 },
                  { header: 'CEP', dataKey: 'zip_code', width: 12 },
                  { header: 'Comunidade', dataKey: 'communities.name', width: 20 },
                  { header: 'Projeto', dataKey: 'projects.name', width: 20 },
                  { header: 'CAF/DAP', dataKey: 'caf_dap_number', width: 15 },
                  { header: 'Validade da CAF', dataKey: 'caf_valid_until', width: 15 },
                  { header: 'Situação da CAF', dataKey: '_caf', width: 22 },
                  { header: 'Propriedade', dataKey: '_propriedade', width: 25 },
                  { header: 'Posse', dataKey: '_posse', width: 15 },
                  { header: 'Área cultivada', dataKey: '_area', width: 15 },
                  { header: 'Produz', dataKey: '_produz', width: 40 },
                  { header: 'App do Cooperado', dataKey: '_app', width: 15 },
                  { header: 'Banco', dataKey: 'bank_name', width: 20 },
                  { header: 'Código do Banco', dataKey: 'bank_code', width: 12 },
                  { header: 'Agência', dataKey: 'branch', width: 12 },
                  { header: 'Conta', dataKey: 'account_number', width: 15 },
                  { header: 'Tipo da Conta', dataKey: 'account_type', width: 15 },
                  { header: 'Titular da Conta', dataKey: 'account_holder_name', width: 25 },
                  { header: 'Chave PIX', dataKey: 'pix_key', width: 25 },
                  { header: 'Tipo PIX', dataKey: 'pix_key_type', width: 15 },
                  { header: 'Tipo de Membro', dataKey: 'member_type', width: 15 },
                  { header: 'Status', dataKey: 'status', width: 12 },
                  { header: 'Data de Cadastro', dataKey: 'registration_date', width: 15 }
                ]
              }}
            />
            <Button variant="outline" onClick={() => setShowImport(true)} disabled={!extras || membersFailed}>
              <Upload className="mr-2 h-4 w-4" />
              Importar
            </Button>
            <Button onClick={() => setShowForm(true)} className="flex items-center space-x-2">
              <Plus className="h-4 w-4" />
              <span>Novo Membro</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <KpiCard label="Membros ativos" detail="ver todos" {...kpi({})} />
          <KpiCard label="CAF a regularizar" detail="sem CAF, vencida ou vence em 60 dias" {...kpi({ caf: CAF_TO_FIX })} />
          <KpiCard label="Sem produção" detail={`sem previsão em ${today.slice(0, 4)} nem produção em 12 meses`} {...kpi({ product: NONE })} {...(!extras && { value: pending, disabled: true })} />
          <KpiCard label="Sem acesso ao app" detail="ainda não têm senha" {...kpi({ app: 'sem' })} />
        </div>
        {membersFailed && <LoadError what="os membros" onRetry={fetchMembers} />}
        {extrasFailed && <LoadError what="posse, área e produção" onRetry={refetchExtras} />}

        <div className="flex items-center space-x-2">
          <Search className="h-4 w-4 text-gray-400" />
          <Input
            placeholder="Buscar por nome, email, CPF ou telefone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="max-w-sm"
          />
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="active">Ativos ({noMembers ? '?' : activeMembers.length})</TabsTrigger>
            <TabsTrigger value="inactive">Inativos ({noMembers ? '?' : inactiveMembers.length})</TabsTrigger>
            <TabsTrigger value="all">Todos</TabsTrigger>
            <TabsTrigger value="pending">Atualizações pendentes</TabsTrigger>
            <TabsTrigger value="map"><MapPin className="h-4 w-4 mr-1" />Mapa</TabsTrigger>
          </TabsList>

          <TabsContent value="active">
            {memberOrgs.length > 0 && (
              <Tabs value={activeOrgFilter} onValueChange={setActiveOrgFilter} className="mb-4">
                <TabsList className="flex-wrap h-auto gap-1">
                  <TabsTrigger value="all">
                    Todos ({activeMembers.length})
                  </TabsTrigger>
                  {memberOrgs.map(org => {
                    const count = activeMembers.filter(m => m.organization_ref_id === org.id).length;
                    return (
                      <TabsTrigger key={org.id} value={org.id}>
                        {org.name} ({count})
                      </TabsTrigger>
                    );
                  })}
                  {activeMembers.some(m => !m.organization_ref_id) && (
                    <TabsTrigger value="sem-org">
                      Sem Organização ({activeMembers.filter(m => !m.organization_ref_id).length})
                    </TabsTrigger>
                  )}
                </TabsList>
              </Tabs>
            )}
            <Card>
              <CardHeader>
                <CardTitle>
                  {activeOrgFilter === 'all' ? 'Membros Ativos' : 
                   activeOrgFilter === 'sem-org' ? 'Membros Ativos - Sem Organização' :
                   `Membros Ativos - ${memberOrgs.find(o => o.id === activeOrgFilter)?.name || ''}`}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderMembersTable(filteredMembers)}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inactive">
            <Card>
              <CardHeader>
                <CardTitle>Membros Inativos</CardTitle>
              </CardHeader>
              <CardContent>
                {renderMembersTable(filteredMembers)}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="all">
            <Card>
              <CardHeader>
                <CardTitle>Todos os Membros</CardTitle>
              </CardHeader>
              <CardContent>
                {renderMembersTable(filteredMembers)}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="pending">
            <PendingProfileUpdates />
          </TabsContent>

          <TabsContent value="map">
            <MembersMap members={members} onRefresh={fetchMembers} />
          </TabsContent>
        </Tabs>

        {organizationId && extras && (
          <ImportMembersDialog
            open={showImport}
            onOpenChange={setShowImport}
            organizationId={organizationId}
            members={members}
            land={extras.land}
            onSaved={() => { fetchMembers(); refetchExtras(); }}
          />
        )}

        <MemberDetailsModal
          isOpen={showDetailsModal}
          onClose={() => setShowDetailsModal(false)}
          member={selectedMember}
        />
      </div>
  );
};

export default Members;
