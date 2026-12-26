
import React, { useState, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Edit, Trash2, Camera, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { Community } from '@/types';
import { Separator } from '@/components/ui/separator';

interface Project {
  id: string;
  name: string;
  description?: string;
  city?: string;
  state?: string;
  created_at: string;
  updated_at: string;
}

interface MemberOrganization {
  id: string;
  name: string;
  description?: string;
}

interface PersonalInfoStepProps {
  formData: any;
  updateFormData: (data: any) => void;
  member?: any;
}

const PersonalInfoStep = ({ formData, updateFormData }: PersonalInfoStepProps) => {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [memberOrganizations, setMemberOrganizations] = useState<MemberOrganization[]>([]);
  const [showNewCommunityModal, setShowNewCommunityModal] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showNewOrgModal, setShowNewOrgModal] = useState(false);
  const [showEditCommunityModal, setShowEditCommunityModal] = useState(false);
  const [showEditProjectModal, setShowEditProjectModal] = useState(false);
  const [showEditOrgModal, setShowEditOrgModal] = useState(false);
  const [editingCommunity, setEditingCommunity] = useState<Community | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editingOrg, setEditingOrg] = useState<MemberOrganization | null>(null);
  const [newCommunity, setNewCommunity] = useState({ name: '', city: '', state: '' });
  const [newProject, setNewProject] = useState({ name: '', description: '', city: '', state: '' });
  const [newOrg, setNewOrg] = useState({ name: '', description: '' });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  useEffect(() => {
    fetchCommunities();
    fetchProjects();
    fetchMemberOrganizations();
  }, []);

  const fetchCommunities = async () => {
    try {
      const { data, error } = await supabase.from('communities').select('*').order('name');
      if (error) throw error;
      setCommunities(data || []);
    } catch (error) {
      console.error('Error fetching communities:', error);
    }
  };

  const fetchProjects = async () => {
    try {
      const { data, error } = await supabase.from('projects').select('*').order('name');
      if (error) throw error;
      setProjects(data || []);
    } catch (error) {
      console.error('Error fetching projects:', error);
    }
  };

  const fetchMemberOrganizations = async () => {
    try {
      const { data, error } = await supabase.from('member_organizations').select('*').order('name');
      if (error) throw error;
      setMemberOrganizations(data || []);
    } catch (error) {
      console.error('Error fetching member organizations:', error);
    }
  };

  const handleChange = (field: string, value: string | boolean) => {
    if ((field === 'community_id' || field === 'project_id' || field === 'organization_ref_id') && (value === '' || value === 'none')) {
      updateFormData({ [field]: null });
    } else {
      updateFormData({ [field]: value });
    }
  };

  const handleCreateCommunity = async () => {
    if (!newCommunity.name.trim()) { toast({ title: 'Erro', description: 'Nome da comunidade é obrigatório', variant: 'destructive' }); return; }
    try {
      const { data, error } = await supabase.from('communities').insert([{ ...newCommunity, organization_id: organizationId }]).select().single();
      if (error) throw error;
      setCommunities([...communities, data]);
      updateFormData({ community_id: data.id });
      setNewCommunity({ name: '', city: '', state: '' });
      setShowNewCommunityModal(false);
      toast({ title: 'Sucesso', description: 'Comunidade criada com sucesso' });
    } catch (error) {
      console.error('Error creating community:', error);
      toast({ title: 'Erro', description: 'Erro ao criar comunidade', variant: 'destructive' });
    }
  };

  const handleCreateProject = async () => {
    if (!newProject.name.trim()) { toast({ title: 'Erro', description: 'Nome do projeto é obrigatório', variant: 'destructive' }); return; }
    try {
      const { data, error } = await supabase.from('projects').insert([{ ...newProject, organization_id: organizationId }]).select().single();
      if (error) throw error;
      setProjects([...projects, data]);
      updateFormData({ project_id: data.id });
      setNewProject({ name: '', description: '', city: '', state: '' });
      setShowNewProjectModal(false);
      toast({ title: 'Sucesso', description: 'Projeto criado com sucesso' });
    } catch (error) {
      console.error('Error creating project:', error);
      toast({ title: 'Erro', description: 'Erro ao criar projeto', variant: 'destructive' });
    }
  };

  const handleCreateOrg = async () => {
    if (!newOrg.name.trim()) { toast({ title: 'Erro', description: 'Nome da organização é obrigatório', variant: 'destructive' }); return; }
    try {
      const { data, error } = await supabase.from('member_organizations').insert([{ ...newOrg, organization_id: organizationId }]).select().single();
      if (error) throw error;
      setMemberOrganizations([...memberOrganizations, data]);
      updateFormData({ organization_ref_id: data.id });
      setNewOrg({ name: '', description: '' });
      setShowNewOrgModal(false);
      toast({ title: 'Sucesso', description: 'Organização criada com sucesso' });
    } catch (error) {
      console.error('Error creating org:', error);
      toast({ title: 'Erro', description: 'Erro ao criar organização', variant: 'destructive' });
    }
  };

  const handleEditCommunity = () => {
    const selected = communities.find(c => c.id === formData.community_id);
    if (selected) { setEditingCommunity(selected); setNewCommunity({ name: selected.name, city: selected.city || '', state: selected.state || '' }); setShowEditCommunityModal(true); }
  };

  const handleEditProject = () => {
    const selected = projects.find(p => p.id === formData.project_id);
    if (selected) { setEditingProject(selected); setNewProject({ name: selected.name, description: selected.description || '', city: selected.city || '', state: selected.state || '' }); setShowEditProjectModal(true); }
  };

  const handleEditOrg = () => {
    const selected = memberOrganizations.find(o => o.id === formData.organization_ref_id);
    if (selected) { setEditingOrg(selected); setNewOrg({ name: selected.name, description: selected.description || '' }); setShowEditOrgModal(true); }
  };

  const handleUpdateCommunity = async () => {
    if (!editingCommunity || !newCommunity.name.trim()) return;
    try {
      const { data, error } = await supabase.from('communities').update(newCommunity).eq('id', editingCommunity.id).select().single();
      if (error) throw error;
      setCommunities(communities.map(c => c.id === editingCommunity.id ? data : c));
      setNewCommunity({ name: '', city: '', state: '' }); setEditingCommunity(null); setShowEditCommunityModal(false);
      toast({ title: 'Sucesso', description: 'Comunidade atualizada com sucesso' });
    } catch (error) { toast({ title: 'Erro', description: 'Erro ao atualizar comunidade', variant: 'destructive' }); }
  };

  const handleUpdateProject = async () => {
    if (!editingProject || !newProject.name.trim()) return;
    try {
      const { data, error } = await supabase.from('projects').update(newProject).eq('id', editingProject.id).select().single();
      if (error) throw error;
      setProjects(projects.map(p => p.id === editingProject.id ? data : p));
      setNewProject({ name: '', description: '', city: '', state: '' }); setEditingProject(null); setShowEditProjectModal(false);
      toast({ title: 'Sucesso', description: 'Projeto atualizado com sucesso' });
    } catch (error) { toast({ title: 'Erro', description: 'Erro ao atualizar projeto', variant: 'destructive' }); }
  };

  const handleUpdateOrg = async () => {
    if (!editingOrg || !newOrg.name.trim()) return;
    try {
      const { data, error } = await supabase.from('member_organizations').update(newOrg).eq('id', editingOrg.id).select().single();
      if (error) throw error;
      setMemberOrganizations(memberOrganizations.map(o => o.id === editingOrg.id ? data : o));
      setNewOrg({ name: '', description: '' }); setEditingOrg(null); setShowEditOrgModal(false);
      toast({ title: 'Sucesso', description: 'Organização atualizada com sucesso' });
    } catch (error) { toast({ title: 'Erro', description: 'Erro ao atualizar organização', variant: 'destructive' }); }
  };

  const handleAddDependent = () => {
    const dependents = [...(formData.dependents || []), { name: '', cpf: '', birth_date: '', relationship: '' }];
    updateFormData({ dependents });
  };

  const handleRemoveDependent = (index: number) => {
    const dependents = [...(formData.dependents || [])];
    dependents.splice(index, 1);
    updateFormData({ dependents });
  };

  const handleUpdateDependent = (index: number, field: string, value: string) => {
    const dependents = [...(formData.dependents || [])];
    dependents[index] = { ...dependents[index], [field]: value };
    updateFormData({ dependents });
  };

  const showSpouseSection = formData.marital_status === 'casado' || formData.marital_status === 'uniao_estavel';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Erro', description: 'Selecione um arquivo de imagem', variant: 'destructive' });
      return;
    }
    setUploadingPhoto(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;
      const filePath = `photos/${fileName}`;
      const { error } = await supabase.storage.from('member-photos').upload(filePath, file);
      if (error) throw error;
      const { data: urlData } = supabase.storage.from('member-photos').getPublicUrl(filePath);
      updateFormData({ photo_url: urlData.publicUrl });
      toast({ title: 'Sucesso', description: 'Foto enviada com sucesso' });
    } catch (error) {
      console.error('Photo upload error:', error);
      toast({ title: 'Erro', description: 'Erro ao enviar foto', variant: 'destructive' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    updateFormData({ photo_url: '' });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Informações Pessoais</h3>

      {/* Photo Upload */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative">
          {formData.photo_url ? (
            <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-primary">
              <img src={formData.photo_url} alt="Foto do membro" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="absolute top-0 right-0 bg-destructive text-destructive-foreground rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div
              className="w-24 h-24 rounded-full border-2 border-dashed border-muted-foreground/40 flex flex-col items-center justify-center cursor-pointer hover:border-primary transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-6 w-6 text-muted-foreground" />
              <span className="text-xs text-muted-foreground mt-1">Foto</span>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoUpload}
          />
        </div>
        {!formData.photo_url && (
          <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingPhoto}>
            {uploadingPhoto ? 'Enviando...' : 'Enviar Foto'}
          </Button>
        )}
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="registration_number">Nº Matrícula</Label>
          <Input id="registration_number" type="number" value={formData.registration_number} onChange={(e) => handleChange('registration_number', e.target.value)} placeholder="Ex: 1" />
        </div>
        <div>
          <Label htmlFor="name">Nome Completo *</Label>
          <Input id="name" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={formData.email} onChange={(e) => handleChange('email', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="cpf">CPF</Label>
          <Input id="cpf" value={formData.cpf} onChange={(e) => handleChange('cpf', e.target.value)} placeholder="000.000.000-00" />
        </div>
        <div>
          <Label htmlFor="caf_dap_number">Nº Caf/Dap</Label>
          <Input id="caf_dap_number" value={formData.caf_dap_number} onChange={(e) => handleChange('caf_dap_number', e.target.value)} placeholder="Ex: 12345678901234" />
        </div>
        <div>
          <Label htmlFor="caf_valid_until">Validade da CAF/DAP</Label>
          <Input id="caf_valid_until" type="date" value={formData.caf_valid_until} onChange={(e) => handleChange('caf_valid_until', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="rg">RG</Label>
          <Input id="rg" value={formData.rg} onChange={(e) => handleChange('rg', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="birth_date">Data de Nascimento</Label>
          <Input id="birth_date" type="date" value={formData.birth_date} onChange={(e) => handleChange('birth_date', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="mother_name">Nome da Mãe</Label>
          <Input id="mother_name" value={formData.mother_name} onChange={(e) => handleChange('mother_name', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="marital_status">Estado Civil</Label>
          <Select value={formData.marital_status || undefined} onValueChange={(value) => handleChange('marital_status', value)}>
            <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="solteiro">Solteiro(a)</SelectItem>
              <SelectItem value="casado">Casado(a)</SelectItem>
              <SelectItem value="divorciado">Divorciado(a)</SelectItem>
              <SelectItem value="viuvo">Viúvo(a)</SelectItem>
              <SelectItem value="uniao_estavel">União Estável</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="phone">Telefone</Label>
          <Input id="phone" value={formData.phone} onChange={(e) => handleChange('phone', e.target.value)} placeholder="(00) 0000-0000" />
        </div>
        <div>
          <Label htmlFor="whatsapp">WhatsApp *</Label>
          <Input id="whatsapp" value={formData.whatsapp} onChange={(e) => handleChange('whatsapp', e.target.value)} placeholder="(00) 00000-0000" required />
        </div>
        <div>
          <Label htmlFor="member_since">Cooperado desde</Label>
          <Input id="member_since" type="date" value={formData.member_since || ''} onChange={(e) => handleChange('member_since', e.target.value)} />
        </div>

        {/* Regime de Trabalho */}
        <div>
          <Label htmlFor="work_regime">Regime de Trabalho</Label>
          <Select value={formData.work_regime || undefined} onValueChange={(value) => handleChange('work_regime', value)}>
            <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="agricultor_familiar">Agricultor Familiar</SelectItem>
              <SelectItem value="assalariado">Assalariado</SelectItem>
              <SelectItem value="autonomo">Autônomo</SelectItem>
              <SelectItem value="meeiro">Meeiro</SelectItem>
              <SelectItem value="arrendatario">Arrendatário</SelectItem>
              <SelectItem value="diarista">Diarista</SelectItem>
              <SelectItem value="outro">Outro</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Organização */}
        <div>
          <Label htmlFor="organization_ref_id">Organização</Label>
          <div className="flex gap-2">
            <Select value={formData.organization_ref_id || 'none'} onValueChange={(value) => handleChange('organization_ref_id', value)}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione uma organização..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhuma organização</SelectItem>
                {memberOrganizations.map((org) => (
                  <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={handleEditOrg} disabled={!formData.organization_ref_id || formData.organization_ref_id === 'none'} title="Editar organização"><Edit className="h-4 w-4" /></Button>
            <Dialog open={showNewOrgModal} onOpenChange={setShowNewOrgModal}>
              <DialogTrigger asChild><Button variant="outline" size="icon" title="Criar nova organização"><Plus className="h-4 w-4" /></Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Nova Organização</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div><Label>Nome *</Label><Input value={newOrg.name} onChange={(e) => setNewOrg({...newOrg, name: e.target.value})} placeholder="Nome da organização" /></div>
                  <div><Label>Descrição</Label><Input value={newOrg.description} onChange={(e) => setNewOrg({...newOrg, description: e.target.value})} /></div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setShowNewOrgModal(false)}>Cancelar</Button>
                    <Button onClick={handleCreateOrg}>Criar Organização</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Comunidade */}
        <div>
          <Label htmlFor="community_id">Comunidade</Label>
          <div className="flex gap-2">
            <Select value={formData.community_id || 'none'} onValueChange={(value) => handleChange('community_id', value)}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione uma comunidade..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhuma comunidade</SelectItem>
                {communities.map((community) => (
                  <SelectItem key={community.id} value={community.id}>{community.name} {community.city && `- ${community.city}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={handleEditCommunity} disabled={!formData.community_id || formData.community_id === 'none'} title="Editar comunidade"><Edit className="h-4 w-4" /></Button>
            <Dialog open={showNewCommunityModal} onOpenChange={setShowNewCommunityModal}>
              <DialogTrigger asChild><Button variant="outline" size="icon" title="Criar nova comunidade"><Plus className="h-4 w-4" /></Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Nova Comunidade</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div><Label>Nome *</Label><Input value={newCommunity.name} onChange={(e) => setNewCommunity({...newCommunity, name: e.target.value})} placeholder="Ex: Vila Rural, Assentamento..." /></div>
                  <div><Label>Cidade</Label><Input value={newCommunity.city} onChange={(e) => setNewCommunity({...newCommunity, city: e.target.value})} /></div>
                  <div><Label>Estado</Label><Input value={newCommunity.state} onChange={(e) => setNewCommunity({...newCommunity, state: e.target.value})} placeholder="Ex: SP, MG, RJ..." /></div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setShowNewCommunityModal(false)}>Cancelar</Button>
                    <Button onClick={handleCreateCommunity}>Criar Comunidade</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Projeto */}
        <div>
          <Label htmlFor="project_id">Projeto</Label>
          <div className="flex gap-2">
            <Select value={formData.project_id || 'none'} onValueChange={(value) => handleChange('project_id', value)}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione um projeto..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum projeto</SelectItem>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>{project.name} {project.city && `- ${project.city}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={handleEditProject} disabled={!formData.project_id || formData.project_id === 'none'} title="Editar projeto"><Edit className="h-4 w-4" /></Button>
            <Dialog open={showNewProjectModal} onOpenChange={setShowNewProjectModal}>
              <DialogTrigger asChild><Button variant="outline" size="icon" title="Criar novo projeto"><Plus className="h-4 w-4" /></Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Novo Projeto</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div><Label>Nome *</Label><Input value={newProject.name} onChange={(e) => setNewProject({...newProject, name: e.target.value})} placeholder="Ex: Projeto Rural..." /></div>
                  <div><Label>Descrição</Label><Input value={newProject.description} onChange={(e) => setNewProject({...newProject, description: e.target.value})} /></div>
                  <div><Label>Cidade</Label><Input value={newProject.city} onChange={(e) => setNewProject({...newProject, city: e.target.value})} /></div>
                  <div><Label>Estado</Label><Input value={newProject.state} onChange={(e) => setNewProject({...newProject, state: e.target.value})} placeholder="Ex: SP, MG, RJ..." /></div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setShowNewProjectModal(false)}>Cancelar</Button>
                    <Button onClick={handleCreateProject}>Criar Projeto</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Checkbox id="is_member" checked={formData.is_member} onCheckedChange={(checked) => handleChange('is_member', checked as boolean)} />
          <Label htmlFor="is_member">É Membro da Cooperativa?</Label>
        </div>

        <div>
          <Label htmlFor="member_type">Tipo de Membro</Label>
          <Select value={formData.member_type} onValueChange={(value) => handleChange('member_type', value)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="cooperado">Cooperado</SelectItem>
              <SelectItem value="nao-cooperado">Não Cooperado</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="status">Status</Label>
          <Select value={formData.status} onValueChange={(value) => handleChange('status', value)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Ativo</SelectItem>
              <SelectItem value="inactive">Inativo</SelectItem>
              <SelectItem value="suspended">Suspenso</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Informações do Cônjuge - condicional */}
      {showSpouseSection && (
        <>
          <Separator className="my-6" />
          <h3 className="text-lg font-semibold mb-4">Informações do Cônjuge</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Nome do Cônjuge</Label>
              <Input value={formData.spouse_name || ''} onChange={(e) => updateFormData({ spouse_name: e.target.value })} />
            </div>
            <div>
              <Label>CPF do Cônjuge</Label>
              <Input value={formData.spouse_cpf || ''} onChange={(e) => updateFormData({ spouse_cpf: e.target.value })} placeholder="000.000.000-00" />
            </div>
            <div>
              <Label>RG do Cônjuge</Label>
              <Input value={formData.spouse_rg || ''} onChange={(e) => updateFormData({ spouse_rg: e.target.value })} />
            </div>
            <div>
              <Label>Data de Nascimento</Label>
              <Input type="date" value={formData.spouse_birth_date || ''} onChange={(e) => updateFormData({ spouse_birth_date: e.target.value })} />
            </div>
            <div>
              <Label>Telefone do Cônjuge</Label>
              <Input value={formData.spouse_phone || ''} onChange={(e) => updateFormData({ spouse_phone: e.target.value })} placeholder="(00) 00000-0000" />
            </div>
            <div>
              <Label>Nome da Mãe do Cônjuge</Label>
              <Input value={formData.spouse_mother_name || ''} onChange={(e) => updateFormData({ spouse_mother_name: e.target.value })} />
            </div>
          </div>
        </>
      )}

      {/* Dependentes */}
      <Separator className="my-6" />
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold">Dependentes</h3>
        <Button variant="outline" size="sm" onClick={handleAddDependent}><Plus className="h-4 w-4 mr-2" />Adicionar Dependente</Button>
      </div>
      {(formData.dependents || []).map((dep: any, index: number) => (
        <div key={index} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end mb-4 p-4 border rounded-lg">
          <div>
            <Label>Nome *</Label>
            <Input value={dep.name} onChange={(e) => handleUpdateDependent(index, 'name', e.target.value)} />
          </div>
          <div>
            <Label>CPF</Label>
            <Input value={dep.cpf} onChange={(e) => handleUpdateDependent(index, 'cpf', e.target.value)} placeholder="000.000.000-00" />
          </div>
          <div>
            <Label>Data de Nascimento</Label>
            <Input type="date" value={dep.birth_date} onChange={(e) => handleUpdateDependent(index, 'birth_date', e.target.value)} />
          </div>
          <div>
            <Label>Parentesco</Label>
            <Select value={dep.relationship || undefined} onValueChange={(value) => handleUpdateDependent(index, 'relationship', value)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="filho">Filho(a)</SelectItem>
                <SelectItem value="enteado">Enteado(a)</SelectItem>
                <SelectItem value="neto">Neto(a)</SelectItem>
                <SelectItem value="sobrinho">Sobrinho(a)</SelectItem>
                <SelectItem value="outro">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Button variant="destructive" size="icon" onClick={() => handleRemoveDependent(index)}><Trash2 className="h-4 w-4" /></Button>
          </div>
        </div>
      ))}

      {/* Edit Modals */}
      <Dialog open={showEditCommunityModal} onOpenChange={setShowEditCommunityModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Comunidade</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={newCommunity.name} onChange={(e) => setNewCommunity({...newCommunity, name: e.target.value})} /></div>
            <div><Label>Cidade</Label><Input value={newCommunity.city} onChange={(e) => setNewCommunity({...newCommunity, city: e.target.value})} /></div>
            <div><Label>Estado</Label><Input value={newCommunity.state} onChange={(e) => setNewCommunity({...newCommunity, state: e.target.value})} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setShowEditCommunityModal(false); setEditingCommunity(null); setNewCommunity({ name: '', city: '', state: '' }); }}>Cancelar</Button>
              <Button onClick={handleUpdateCommunity}>Atualizar Comunidade</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showEditProjectModal} onOpenChange={setShowEditProjectModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Projeto</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={newProject.name} onChange={(e) => setNewProject({...newProject, name: e.target.value})} /></div>
            <div><Label>Descrição</Label><Input value={newProject.description} onChange={(e) => setNewProject({...newProject, description: e.target.value})} /></div>
            <div><Label>Cidade</Label><Input value={newProject.city} onChange={(e) => setNewProject({...newProject, city: e.target.value})} /></div>
            <div><Label>Estado</Label><Input value={newProject.state} onChange={(e) => setNewProject({...newProject, state: e.target.value})} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setShowEditProjectModal(false); setEditingProject(null); setNewProject({ name: '', description: '', city: '', state: '' }); }}>Cancelar</Button>
              <Button onClick={handleUpdateProject}>Atualizar Projeto</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showEditOrgModal} onOpenChange={setShowEditOrgModal}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Organização</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={newOrg.name} onChange={(e) => setNewOrg({...newOrg, name: e.target.value})} /></div>
            <div><Label>Descrição</Label><Input value={newOrg.description} onChange={(e) => setNewOrg({...newOrg, description: e.target.value})} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setShowEditOrgModal(false); setEditingOrg(null); setNewOrg({ name: '', description: '' }); }}>Cancelar</Button>
              <Button onClick={handleUpdateOrg}>Atualizar Organização</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PersonalInfoStep;
