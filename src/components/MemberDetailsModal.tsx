import React, { useState, useEffect } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { User, MapPin, Phone, Mail, Briefcase, Home, DollarSign, Download, Users, Heart, IdCard } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Member } from '@/types';
import { dateOnlyBR } from '@/lib/memberList';
import { formatDateForDisplay, formatCurrencyBR } from '@/utils/dateUtils';
import { numberToWordsBRL } from '@/utils/numberUtils';
import CooperativeQuotaPayments from './CooperativeQuotaPayments';
import MemberDocumentsView from './MemberDocumentsView';
import jsPDF from 'jspdf';
import { generateIdCardsPdf, IdCardPerson } from '@/utils/idCardPdf';
import MemberAppAccessSection from '@/components/MemberAppAccessSection';
import { useIdCardSettings, DEFAULT_ID_CARD_SETTINGS } from '@/hooks/useIdCardSettings';

interface MemberDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: Member | null;
}

interface CooperativeParticipation {
  id: string;
  quota_value: number;
  payment_date: string;
  payment_proof_file_path: string;
  total_installments: number;
  installment_type: string;
  payment_start_date: string;
}

interface LandInformation {
  productive_area: number;
  area_unit: string;
  property_location: string;
  property_registration_number: string;
  possession_type: string;
  property_name?: string;
  location_area?: string;
  economic_activity?: string;
  total_area?: number;
  cultivated_area?: number;
  land_owner_caf_cpf?: string;
}

interface SpouseData {
  name?: string;
  cpf?: string;
  rg?: string;
  birth_date?: string;
  phone?: string;
  mother_name?: string;
}

interface DependentData {
  id: string;
  name: string;
  cpf?: string;
  birth_date?: string;
  relationship?: string;
}

const MemberDetailsModal = ({ isOpen, onClose, member }: MemberDetailsModalProps) => {
  const { currentOrganization } = useOrganization();
  const { settings: idCardSettings } = useIdCardSettings(currentOrganization?.id ?? null);
  const [cooperativeData, setCooperativeData] = useState<CooperativeParticipation | null>(null);
  const [landData, setLandData] = useState<LandInformation | null>(null);
  const [spouseData, setSpouseData] = useState<SpouseData | null>(null);
  const [dependentsData, setDependentsData] = useState<DependentData[]>([]);
  const [organizationName, setOrganizationName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (member && isOpen) {
      fetchMemberDetails();
    }
  }, [member, isOpen]);

  const fetchMemberDetails = async () => {
    if (!member) return;

    setLoading(true);
    try {
      const [cooperativeRes, landRes, spouseRes, dependentsRes] = await Promise.all([
        supabase.from('cooperative_participation').select('*').eq('member_id', member.id).single(),
        supabase.from('land_information').select('*').eq('member_id', member.id).single(),
        supabase.from('member_spouses').select('*').eq('member_id', member.id).single(),
        supabase.from('member_dependents').select('*').eq('member_id', member.id).order('created_at'),
      ]);

      if (!cooperativeRes.error || cooperativeRes.error.code === 'PGRST116') {
        setCooperativeData(cooperativeRes.data);
      }
      if (!landRes.error || landRes.error.code === 'PGRST116') {
        setLandData(landRes.data);
      }
      if (!spouseRes.error || spouseRes.error.code === 'PGRST116') {
        setSpouseData(spouseRes.data);
      }
      setDependentsData(dependentsRes.data || []);

      // Fetch organization name (main cooperative)
      if ((member as any).organization_id) {
        const { data: orgData } = await supabase
          .from('organizations')
          .select('name')
          .eq('id', (member as any).organization_id)
          .single();
        setOrganizationName(orgData?.name || null);
      } else if ((member as any).organization_ref_id) {
        const { data: orgData } = await supabase
          .from('member_organizations')
          .select('name')
          .eq('id', (member as any).organization_ref_id)
          .single();
        setOrganizationName(orgData?.name || null);
      } else {
        setOrganizationName(null);
      }
    } catch (error) {
      console.error('Error fetching member details:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadImageAsBase64 = (url: string, minSize = 0): Promise<string | null> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (minSize > 0 && (w < minSize || h < minSize)) {
          const scale = minSize / Math.min(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  const loadLogoAsBase64 = (): Promise<string | null> => {
    const logoUrl = currentOrganization?.logo_url || '/lovable-uploads/62c600e8-9410-4bac-b20b-4023dba317b7.png';
    return loadImageAsBase64(logoUrl, 400);
  };

  const checkPageBreak = (pdf: jsPDF, yPosition: number, needed: number = 30): number => {
    if (yPosition + needed > pdf.internal.pageSize.height - 20) {
      pdf.addPage();
      return 30;
    }
    return yPosition;
  };

  const downloadPersonalInfo = async () => {
    if (!member) return;

    try {
      const pdf = new jsPDF();
      const pageWidth = pdf.internal.pageSize.width;
      const margin = 20;
      let yPosition = 20;

      const coopName = organizationName || 'Cooperativa';

      // Logo
      const logoBase64 = await loadLogoAsBase64();
      if (logoBase64) {
        pdf.addImage(logoBase64, 'PNG', margin, yPosition, 30, 30);
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'bold');
        pdf.text(coopName, margin + 35, yPosition + 12);
        yPosition += 35;
      } else {
        pdf.setFontSize(20);
        pdf.setFont('helvetica', 'bold');
        pdf.text(coopName, pageWidth / 2, yPosition + 10, { align: 'center' });
        yPosition += 20;
      }

      pdf.setFontSize(12);
      pdf.setFont('helvetica', 'normal');
      const regNumber = (member as any).registration_number;
      const fichaTitle = regNumber ? `Ficha de Matrícula Nº ${regNumber}` : 'Ficha de Matrícula';
      pdf.text(fichaTitle, pageWidth / 2, yPosition, { align: 'center' });
      yPosition += 10;
      pdf.line(margin, yPosition, pageWidth - margin, yPosition);
      yPosition += 15;

      // Helper to render a section
      const renderSection = (title: string, items: { label: string; value: string }[]) => {
        yPosition = checkPageBreak(pdf, yPosition, 20 + items.length * 8);
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text(title, margin, yPosition);
        yPosition += 10;
        pdf.setFontSize(10);
        items.forEach(item => {
          yPosition = checkPageBreak(pdf, yPosition, 10);
          pdf.setFont('helvetica', 'bold');
          pdf.text(item.label, margin, yPosition);
          pdf.setFont('helvetica', 'normal');
          pdf.text(item.value || 'Não informado', margin + 50, yPosition);
          yPosition += 8;
        });
        yPosition += 5;
      };

      // Personal Information
      const workRegimeLabels: Record<string, string> = {
        agricultor_familiar: 'Agricultor Familiar',
        assalariado: 'Assalariado',
        autonomo: 'Autônomo',
        aposentado: 'Aposentado',
        outro: 'Outro',
      };
      renderSection('INFORMAÇÕES PESSOAIS', [
        { label: 'Matrícula Nº:', value: regNumber ? String(regNumber) : 'Não informado' },
        { label: 'Nome:', value: member.name },
        { label: 'CPF:', value: member.cpf || 'Não informado' },
        { label: 'RG:', value: member.rg || 'Não informado' },
        { label: 'Data de Nascimento:', value: member.birth_date ? formatDateForDisplay(member.birth_date) : 'Não informado' },
        { label: 'Estado Civil:', value: member.marital_status || 'Não informado' },
        { label: 'Nome da Mãe:', value: member.mother_name || 'Não informado' },
        { label: 'Regime de Trabalho:', value: workRegimeLabels[(member as any).work_regime] || (member as any).work_regime || 'Não informado' },
        { label: 'Organização:', value: organizationName || 'Não informado' },
      ]);

      // Contact
      renderSection('CONTATO', [
        { label: 'Email:', value: member.email || 'Não informado' },
        { label: 'Telefone:', value: member.phone || 'Não informado' },
        { label: 'WhatsApp:', value: member.whatsapp || 'Não informado' },
        { label: 'CAF/DAP:', value: member.caf_dap_number || 'Não informado' },
        { label: 'Validade da CAF:', value: member.caf_valid_until ? dateOnlyBR(member.caf_valid_until) : 'Não informado' },
      ]);

      // Spouse
      if (spouseData && (member.marital_status === 'casado' || member.marital_status === 'uniao_estavel')) {
        renderSection('INFORMAÇÕES DO CÔNJUGE', [
          { label: 'Nome:', value: spouseData.name || 'Não informado' },
          { label: 'CPF:', value: spouseData.cpf || 'Não informado' },
          { label: 'RG:', value: spouseData.rg || 'Não informado' },
          { label: 'Data de Nascimento:', value: spouseData.birth_date ? formatDateForDisplay(spouseData.birth_date) : 'Não informado' },
          { label: 'Telefone:', value: spouseData.phone || 'Não informado' },
          { label: 'Nome da Mãe:', value: spouseData.mother_name || 'Não informado' },
        ]);
      }

      // Dependents
      if (dependentsData.length > 0) {
        yPosition = checkPageBreak(pdf, yPosition, 20 + dependentsData.length * 24);
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text('DEPENDENTES', margin, yPosition);
        yPosition += 10;
        pdf.setFontSize(10);
        dependentsData.forEach((dep, idx) => {
          yPosition = checkPageBreak(pdf, yPosition, 28);
          pdf.setFont('helvetica', 'bold');
          pdf.text(`Dependente ${idx + 1}:`, margin, yPosition);
          yPosition += 8;
          pdf.setFont('helvetica', 'normal');
          pdf.text(`Nome: ${dep.name}`, margin + 5, yPosition); yPosition += 7;
          pdf.text(`CPF: ${dep.cpf || '-'}  |  Nascimento: ${dep.birth_date ? formatDateForDisplay(dep.birth_date) : '-'}  |  Parentesco: ${dep.relationship || '-'}`, margin + 5, yPosition);
          yPosition += 10;
        });
        yPosition += 5;
      }

      // Address
      renderSection('ENDEREÇO', [
        { label: 'Rua:', value: member.street || 'Não informado' },
        { label: 'Número:', value: member.number || 'Não informado' },
        { label: 'Bairro:', value: member.neighborhood || 'Não informado' },
        { label: 'Cidade:', value: member.city || 'Não informado' },
        { label: 'Estado:', value: member.state || 'Não informado' },
        { label: 'CEP:', value: member.zip_code || 'Não informado' },
      ]);

      // Land Information
      if (landData) {
        renderSection('INFORMAÇÕES DA TERRA', [
          { label: 'Nome da Propriedade:', value: landData.property_name || 'Não informado' },
          { label: 'Localização da Área:', value: landData.location_area || 'Não informado' },
          { label: 'Área Produtiva:', value: `${landData.productive_area || '-'} ${landData.area_unit || 'hectares'}` },
          { label: 'Área Total:', value: landData.total_area ? `${landData.total_area} ${landData.area_unit || 'hectares'}` : 'Não informado' },
          { label: 'Área Cultivada:', value: landData.cultivated_area ? `${landData.cultivated_area} ${landData.area_unit || 'hectares'}` : 'Não informado' },
          { label: 'Atividade Econômica:', value: landData.economic_activity || 'Não informado' },
          { label: 'Tipo de Posse:', value: landData.possession_type || 'Não informado' },
          { label: 'Localização:', value: landData.property_location || 'Não informado' },
          { label: 'Nº de Registro:', value: landData.property_registration_number || 'Não informado' },
          { label: 'CAF/CPF do Dono:', value: landData.land_owner_caf_cpf || 'Não informado' },
        ]);
      }

      // Capital Social
      if (cooperativeData && cooperativeData.quota_value) {
        yPosition = checkPageBreak(pdf, yPosition, 40);
        pdf.setFontSize(12);
        pdf.setFont('helvetica', 'bold');
        pdf.text('CAPITAL SOCIAL', margin, yPosition);
        yPosition += 8;

        const quotaValue = cooperativeData.quota_value || 0;
        const totalInstallments = cooperativeData.total_installments || 1;
        const installmentValue = quotaValue / totalInstallments;

        let capitalText = '';
        if (totalInstallments <= 1) {
          capitalText = `Capital Social: ${formatCurrencyBR(quotaValue)} (${numberToWordsBRL(quotaValue)}), a ser integralizado no ato da inscrição.`;
        } else {
          const firstInstallment = installmentValue;
          const remainingInstallments = totalInstallments - 1;
          const remainingValue = installmentValue;
          capitalText = `Capital Social: ${formatCurrencyBR(quotaValue)} (${numberToWordsBRL(quotaValue)}), a ser integralizado o valor de ${formatCurrencyBR(firstInstallment)} (${numberToWordsBRL(firstInstallment)}) no ato da inscrição e o restante em até ${remainingInstallments} parcelas, pagas mensalmente, no valor de ${formatCurrencyBR(remainingValue)} (${numberToWordsBRL(remainingValue)}).`;
        }

        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
        const capitalLines = pdf.splitTextToSize(capitalText, pageWidth - margin * 2);
        for (const line of capitalLines) {
          yPosition = checkPageBreak(pdf, yPosition, 6);
          pdf.text(line, margin, yPosition);
          yPosition += 6;
        }
        yPosition += 6;
      }

      // Declaração
      yPosition = checkPageBreak(pdf, yPosition, 30);
      pdf.setFontSize(12);
      pdf.setFont('helvetica', 'bold');
      pdf.text('DECLARAÇÃO', margin, yPosition);
      yPosition += 8;

      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      const declarationText = 'Declaro que a minha filiação na COOAFETO foi de minha livre e espontânea vontade, e que estou ciente e de acordo com as normas constantes no Estatuto Social da referida Cooperativa.';
      const declLines = pdf.splitTextToSize(declarationText, pageWidth - margin * 2);
      for (const line of declLines) {
        yPosition = checkPageBreak(pdf, yPosition, 6);
        pdf.text(line, margin, yPosition);
        yPosition += 6;
      }
      yPosition += 10;

      // Local e data
      yPosition = checkPageBreak(pdf, yPosition, 120);
      pdf.setFontSize(10);
      pdf.text('Darcinópolis - TO, _________ / _____________ / ______________', margin, yPosition);
      yPosition += 20;

      // Assinatura - Cooperado
      const lineWidth = pageWidth - margin * 2;
      const centerX = pageWidth / 2;

      pdf.line(margin + 20, yPosition, pageWidth - margin - 20, yPosition);
      yPosition += 5;
      pdf.text('Cooperado(a)', centerX, yPosition, { align: 'center' });
      yPosition += 15;

      // Assinatura - Presidente
      pdf.line(margin + 20, yPosition, pageWidth - margin - 20, yPosition);
      yPosition += 5;
      pdf.text('Presidente', centerX, yPosition, { align: 'center' });
      yPosition += 15;

      // Assinatura - Diretor Financeiro
      pdf.line(margin + 20, yPosition, pageWidth - margin - 20, yPosition);
      yPosition += 5;
      pdf.text('Diretor Financeiro', centerX, yPosition, { align: 'center' });
      yPosition += 15;

      // Testemunhas
      pdf.text('Testemunhas', margin, yPosition);
      yPosition += 10;

      pdf.text('1)', margin, yPosition);
      pdf.line(margin + 8, yPosition, pageWidth - margin, yPosition);
      yPosition += 12;

      pdf.text('2)', margin, yPosition);
      pdf.line(margin + 8, yPosition, pageWidth - margin, yPosition);
      yPosition += 10;

      // Footer
      yPosition = checkPageBreak(pdf, yPosition, 25);
      pdf.line(margin, yPosition, pageWidth - margin, yPosition);
      yPosition += 10;
      pdf.setFontSize(8);
      pdf.setFont('helvetica', 'italic');
      pdf.text(`Ficha gerada em: ${new Date().toLocaleString('pt-BR')}`, margin, yPosition);

      pdf.save(`ficha_matricula_${member.name.replace(/\s+/g, '_').toLowerCase()}.pdf`);
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
    }
  };

  const generateIdCards = async () => {
    if (!member) return;
    try {
      const logoBase64 = await loadLogoAsBase64();
      const cafNumber = (member as any).caf_dap_number || '';

      const people: IdCardPerson[] = [];
      people.push({
        name: member.name,
        cpf: member.cpf,
        role: 'Cooperado(a)',
        roleLabel: 'nome do cooperado',
        registrationNumber: (member as any).registration_number,
        birthDate: member.birth_date,
        registrationDate: (member as any).member_since || (member as any).registration_date,
        cafNumber,
        photoUrl: (member as any).photo_url,
      });

      if (spouseData?.name && (member.marital_status === 'casado' || member.marital_status === 'uniao_estavel')) {
        people.push({
          name: spouseData.name,
          cpf: spouseData.cpf,
          role: 'Cônjuge',
          roleLabel: 'nome do cônjuge',
          birthDate: spouseData.birth_date,
          cafNumber,
        });
      }
      dependentsData.forEach((dep) => {
        people.push({
          name: dep.name,
          cpf: dep.cpf,
          role: 'Dependente',
          roleLabel: 'nome do dependente',
          relationship: dep.relationship,
          birthDate: dep.birth_date,
          cafNumber,
        });
      });

      const settings = idCardSettings || {
        organization_id: currentOrganization?.id || '',
        ...DEFAULT_ID_CARD_SETTINGS,
      };

      await generateIdCardsPdf({
        people,
        settings,
        org: {
          name: currentOrganization?.name || organizationName || 'Cooperativa',
          cnpj: (currentOrganization as any)?.cnpj,
          address: (currentOrganization as any)?.address,
          city: (currentOrganization as any)?.city,
          state: (currentOrganization as any)?.state,
          phone: (currentOrganization as any)?.phone,
          email: (currentOrganization as any)?.email,
          logoUrl: (currentOrganization as any)?.logo_url,
        },
        logoBase64,
        loadImageAsBase64,
        fileName: `carteirinhas_${member.name.replace(/\s+/g, '_').toLowerCase()}.pdf`,
      });
    } catch (error) {
      console.error('Erro ao gerar carteirinhas:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="default">Ativo</Badge>;
      case 'inactive':
        return <Badge variant="destructive">Inativo</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const workRegimeLabels: Record<string, string> = {
    agricultor_familiar: 'Agricultor Familiar',
    assalariado: 'Assalariado',
    autonomo: 'Autônomo',
    aposentado: 'Aposentado',
    outro: 'Outro',
  };

  const showSpouse = member && (member.marital_status === 'casado' || member.marital_status === 'uniao_estavel');

  if (!member) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center space-x-2">
              <User className="h-5 w-5" />
              <span>Detalhes do Membro: {member.name}</span>
              {getStatusBadge(member.status)}
            </DialogTitle>
            <div className="flex items-center space-x-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={generateIdCards}
                className="flex items-center space-x-2"
              >
                <IdCard className="h-4 w-4" />
                <span>Carteirinhas</span>
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={downloadPersonalInfo}
                className="flex items-center space-x-2"
              >
                <Download className="h-4 w-4" />
                <span>Baixar PDF</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        <Tabs defaultValue="personal" className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="personal">Pessoal</TabsTrigger>
            <TabsTrigger value="address">Endereço</TabsTrigger>
            <TabsTrigger value="land">Terra</TabsTrigger>
            <TabsTrigger value="cooperative">Cooperativa</TabsTrigger>
            <TabsTrigger value="documents">Documentos</TabsTrigger>
            <TabsTrigger value="app">App</TabsTrigger>
          </TabsList>

          <TabsContent value="personal" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <User className="h-5 w-5" />
                  <span>Informações Pessoais</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Nome Completo</label>
                    <p className="font-medium">{member.name}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">CPF</label>
                    <p className="font-medium">{member.cpf || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">RG</label>
                    <p className="font-medium">{member.rg || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Data de Nascimento</label>
                    <p className="font-medium">
                      {member.birth_date ? formatDateForDisplay(member.birth_date) : 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Estado Civil</label>
                    <p className="font-medium">{member.marital_status || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Nome da Mãe</label>
                    <p className="font-medium">{member.mother_name || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Regime de Trabalho</label>
                    <p className="font-medium">{workRegimeLabels[(member as any).work_regime] || (member as any).work_regime || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Organização</label>
                    <p className="font-medium">{organizationName || 'Não informado'}</p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground flex items-center space-x-1">
                      <Mail className="h-4 w-4" />
                      <span>Email</span>
                    </label>
                    <p className="font-medium">{member.email || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground flex items-center space-x-1">
                      <Phone className="h-4 w-4" />
                      <span>Telefone</span>
                    </label>
                    <p className="font-medium">{member.phone || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">WhatsApp</label>
                    <p className="font-medium">{member.whatsapp}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">CAF/DAP</label>
                    <p className="font-medium">{member.caf_dap_number || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Validade da CAF</label>
                    <p className="font-medium">{member.caf_valid_until ? dateOnlyBR(member.caf_valid_until) : 'Não informado'}</p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Tipo de Membro</label>
                    <p className="font-medium">{member.member_type || 'Regular'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Cooperado desde</label>
                    <p className="font-medium">
                      {(member as any).member_since ? formatDateForDisplay((member as any).member_since) : 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Data de Registro</label>
                    <p className="font-medium">
                      {member.registration_date ? formatDateForDisplay(member.registration_date) : 'Não informado'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Spouse Section */}
            {showSpouse && spouseData && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Heart className="h-5 w-5" />
                    <span>Informações do Cônjuge</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Nome</label>
                      <p className="font-medium">{spouseData.name || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">CPF</label>
                      <p className="font-medium">{spouseData.cpf || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">RG</label>
                      <p className="font-medium">{spouseData.rg || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Data de Nascimento</label>
                      <p className="font-medium">{spouseData.birth_date ? formatDateForDisplay(spouseData.birth_date) : 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Telefone</label>
                      <p className="font-medium">{spouseData.phone || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Nome da Mãe</label>
                      <p className="font-medium">{spouseData.mother_name || 'Não informado'}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Dependents Section */}
            {dependentsData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Users className="h-5 w-5" />
                    <span>Dependentes ({dependentsData.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dependentsData.map((dep, idx) => (
                    <div key={dep.id} className="border rounded-lg p-3">
                      <p className="font-medium text-sm mb-1">Dependente {idx + 1}</p>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <span className="text-muted-foreground">Nome: </span>
                          <span>{dep.name}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">CPF: </span>
                          <span>{dep.cpf || '-'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Nascimento: </span>
                          <span>{dep.birth_date ? formatDateForDisplay(dep.birth_date) : '-'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Parentesco: </span>
                          <span>{dep.relationship || '-'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="address" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <MapPin className="h-5 w-5" />
                  <span>Endereço</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Rua</label>
                    <p className="font-medium">{member.street || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Número</label>
                    <p className="font-medium">{member.number || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Bairro</label>
                    <p className="font-medium">{member.neighborhood || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Cidade</label>
                    <p className="font-medium">{member.city || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Estado</label>
                    <p className="font-medium">{member.state || 'Não informado'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">CEP</label>
                    <p className="font-medium">{member.zip_code || 'Não informado'}</p>
                  </div>
                </div>

                {landData && (
                  <>
                    <Separator />
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Nome da Propriedade</label>
                        <p className="font-medium">{landData.property_name || 'Não informado'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Localização da Área</label>
                        <p className="font-medium">{landData.location_area || 'Não informado'}</p>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="land" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Home className="h-5 w-5" />
                  <span>Informações da Terra</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {landData ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Nome da Propriedade</label>
                      <p className="font-medium">{landData.property_name || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Localização da Área</label>
                      <p className="font-medium">{landData.location_area || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Área Produtiva</label>
                      <p className="font-medium">
                        {landData.productive_area || '-'} {landData.area_unit || 'hectares'}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Área Total</label>
                      <p className="font-medium">
                        {landData.total_area ? `${landData.total_area} ${landData.area_unit || 'hectares'}` : 'Não informado'}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Área Cultivada</label>
                      <p className="font-medium">
                        {landData.cultivated_area ? `${landData.cultivated_area} ${landData.area_unit || 'hectares'}` : 'Não informado'}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Atividade Econômica</label>
                      <p className="font-medium">{landData.economic_activity || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Tipo de Posse</label>
                      <p className="font-medium">{landData.possession_type || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Localização da Propriedade</label>
                      <p className="font-medium">{landData.property_location || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Número de Registro</label>
                      <p className="font-medium">{landData.property_registration_number || 'Não informado'}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">CAF/CPF do Dono da Terra</label>
                      <p className="font-medium">{landData.land_owner_caf_cpf || 'Não informado'}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Nenhuma informação de terra cadastrada</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="cooperative" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Briefcase className="h-5 w-5" />
                  <span>Participação na Cooperativa</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {cooperativeData ? (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Valor da Cota Parte</label>
                        <p className="font-medium text-lg">
                          {formatCurrencyBR(cooperativeData.quota_value || 0)}
                        </p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Parcelas Acordadas</label>
                        <p className="font-medium text-lg">{cooperativeData.total_installments || 1}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Data Início de Pagamento</label>
                        <p className="font-medium">
                          {cooperativeData.payment_start_date
                            ? formatDateForDisplay(cooperativeData.payment_start_date)
                            : (cooperativeData.payment_date ? formatDateForDisplay(cooperativeData.payment_date) : 'Não informado')}
                        </p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Tipo de Parcelamento</label>
                        <p className="font-medium">
                          {cooperativeData.installment_type === 'single' ? 'Pagamento Único' : 'Parcelado'}
                        </p>
                      </div>
                    </div>
                    {(cooperativeData.total_installments || 1) > 1 && cooperativeData.quota_value > 0 && (
                      <div className="p-3 rounded-lg bg-muted border">
                        <p className="text-sm text-muted-foreground">
                          Valor de cada parcela: <span className="font-semibold text-foreground">
                            {formatCurrencyBR(cooperativeData.quota_value / (cooperativeData.total_installments || 1))}
                          </span>
                          {' '}({cooperativeData.total_installments}x)
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-muted-foreground">Nenhuma participação cooperativa cadastrada</p>
                )}
              </CardContent>
            </Card>

            {cooperativeData && (
              <CooperativeQuotaPayments
                participationId={cooperativeData.id}
                quotaValue={cooperativeData.quota_value || 0}
                onPaymentsUpdate={fetchMemberDetails}
              />
            )}
          </TabsContent>

          <TabsContent value="documents" className="space-y-4">
            {member && <MemberDocumentsView memberId={member.id} />}
          </TabsContent>
          <TabsContent value="app" className="space-y-4">
            {member && (
              <MemberAppAccessSection
                memberId={member.id}
                hasPassword={!!(member as any).app_password_hash}
                lastLoginAt={(member as any).app_last_login_at}
                passwordSetAt={(member as any).app_password_set_at}
              />
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

export default MemberDetailsModal;
