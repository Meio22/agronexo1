
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { Member } from '@/types';
import PersonalInfoStep from '@/components/forms/PersonalInfoStep';
import AddressStep from '@/components/forms/AddressStep';
import LandInfoStep from '@/components/forms/LandInfoStep';
import CooperativeStep from '@/components/forms/CooperativeStep';
import DocumentsStep from '@/components/forms/DocumentsStep';
import BankInfoStep from '@/components/forms/BankInfoStep';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useRegras } from '@/hooks/useRepasse';

interface MemberFormWizardProps {
  member?: Member;
  onSubmit: (memberData: any) => void;
  onCancel: () => void;
  isLoading: boolean;
}

const MemberFormWizard = ({ member, onSubmit, onCancel, isLoading }: MemberFormWizardProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  
  const landInfo = (member as any)?._landInfo;
  const spouseInfo = (member as any)?._spouseInfo;
  const dependentsInfo = (member as any)?._dependents;
  const cooperativeInfo = (member as any)?._cooperativeInfo;
  const [formData, setFormData] = useState({
    // Personal Info
    id: member?.id || null,
    registration_number: member?.registration_number || '',
    name: member?.name || '',
    email: member?.email || '',
    birth_date: member?.birth_date || '',
    cpf: member?.cpf || '',
    rg: member?.rg || '',
    mother_name: member?.mother_name || '',
    marital_status: member?.marital_status || '',
    phone: member?.phone || '',
    whatsapp: member?.whatsapp || '',
    caf_dap_number: member?.caf_dap_number || '',
    caf_valid_until: member?.caf_valid_until || '',
    member_type: member?.member_type || 'cooperado',
    status: member?.status || 'active',
    is_member: member?.is_member ?? true,
    member_since: (member as any)?.member_since || '',
    photo_url: (member as any)?.photo_url || '',
    community_id: member?.community_id || null,
    project_id: member?.project_id || null,
    work_regime: (member as any)?.work_regime || '',
    organization_ref_id: (member as any)?.organization_ref_id || null,
    
    // Spouse Info
    spouse_name: spouseInfo?.name || '',
    spouse_cpf: spouseInfo?.cpf || '',
    spouse_rg: spouseInfo?.rg || '',
    spouse_birth_date: spouseInfo?.birth_date || '',
    spouse_phone: spouseInfo?.phone || '',
    spouse_mother_name: spouseInfo?.mother_name || '',
    
    // Dependents
    dependents: (dependentsInfo || []).map((d: any) => ({ id: d.id, name: d.name, cpf: d.cpf || '', birth_date: d.birth_date || '', relationship: d.relationship || '' })) as Array<{ name: string; cpf: string; birth_date: string; relationship: string; id?: string }>,
    
    // Address Info
    street: member?.street || '',
    number: member?.number || '',
    neighborhood: member?.neighborhood || '',
    city: member?.city || '',
    state: member?.state || '',
    zip_code: member?.zip_code || '',
    property_name: landInfo?.property_name || '',
    location_area: landInfo?.location_area || '',
    
    // Bank Info
    bank_name: member?.bank_name || '',
    bank_code: member?.bank_code || '',
    branch: member?.branch || '',
    account_number: member?.account_number || '',
    account_type: member?.account_type || '',
    account_holder_name: member?.account_holder_name || '',
    pix_key: member?.pix_key || '',
    pix_key_type: member?.pix_key_type || '',
    
    // Land Info
    productive_area: landInfo?.productive_area?.toString() || '',
    area_unit: landInfo?.area_unit || 'hectares',
    property_location: landInfo?.property_location || '',
    property_registration_number: landInfo?.property_registration_number || '',
    land_regularization_certificate: landInfo?.land_regularization_certificate || '',
    possession_type: landInfo?.possession_type || '',
    property_sketch: landInfo?.property_sketch || '',
    geographical_coordinates: landInfo?.geographical_coordinates || '',
    total_area: landInfo?.total_area?.toString() || '',
    cultivated_area: landInfo?.cultivated_area?.toString() || '',
    economic_activity: landInfo?.economic_activity || '',
    land_owner_caf_cpf: landInfo?.land_owner_caf_cpf || '',
    
    // Cooperative Participation
    quota_value: cooperativeInfo?.quota_value?.toString() || '',
    total_installments: cooperativeInfo?.total_installments?.toString() || '1',
    payment_start_date: cooperativeInfo?.payment_start_date || '',
    payment_proof: null,
    payment_proof_path: cooperativeInfo?.payment_proof_path || '',
    payment_proof_file_path: cooperativeInfo?.payment_proof_file_path || '',
    
    // Documents
    documents: []
  });

  // Cadastro novo já vem com a cota padrão da cooperativa
  const { data: regras } = useRegras(useOrganizationId());
  useEffect(() => {
    if (member || !regras?.cota) return;
    setFormData((f) => (f.quota_value ? f : { ...f, quota_value: String(regras.cota), total_installments: String(regras.parcelas) }));
  }, [member, regras?.cota, regras?.parcelas]);

  const steps = [
    { title: 'Informações Pessoais', component: PersonalInfoStep },
    { title: 'Endereço', component: AddressStep },
    { title: 'Informações Bancárias', component: BankInfoStep },
    { title: 'Informações da Terra', component: LandInfoStep },
    { title: 'Participação Cooperativa', component: CooperativeStep },
    { title: 'Documentos', component: DocumentsStep }
  ];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = () => {
    // Clean up the form data before submitting
    const cleanedData = {
      ...formData,
      // Ensure null values for empty fields
      registration_number: formData.registration_number ? parseInt(String(formData.registration_number), 10) : null,
      birth_date: formData.birth_date === '' ? null : formData.birth_date,
      community_id: formData.community_id === 'none' || formData.community_id === '' ? null : formData.community_id,
      project_id: formData.project_id === 'none' || formData.project_id === '' ? null : formData.project_id,
      payment_start_date: formData.payment_start_date === '' ? null : formData.payment_start_date,
    };
    
    console.log('Submitting cleaned member data:', cleanedData);
    console.log('Form data keys:', Object.keys(cleanedData));
    console.log('Non-null values:', Object.entries(cleanedData).filter(([key, value]) => value !== null && value !== ''));
    onSubmit(cleanedData);
  };

  const isStepComplete = (stepIndex: number) => {
    switch (stepIndex) {
      case 0: // Personal Info
        return formData.name && formData.whatsapp;
      case 1: // Address
        return true; // Address is optional
      case 2: // Bank Info
        return true; // Bank info is optional
      case 3: // Land Info
        return true; // Land info is optional
      case 4: // Cooperative
        return true; // Cooperative is optional
      case 5: // Documents
        return true; // Documents are optional
      default:
        return false;
    }
  };

  const updateFormData = (updates: any) => {
    console.log('Updating form data with:', updates);
    setFormData(prev => ({ ...prev, ...updates }));
  };

  const CurrentStepComponent = steps[currentStep].component;

  return (
    <div className="w-full max-w-6xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="text-center">
            {member ? 'Editar Membro' : 'Cadastrar Novo Membro'}
          </CardTitle>
          
          {/* Step indicator */}
          <div className="flex justify-center space-x-4 mt-4">
            {steps.map((step, index) => (
              <div key={index} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  index === currentStep 
                    ? 'bg-primary text-primary-foreground' 
                    : index < currentStep 
                      ? 'bg-green-500 text-white' 
                      : 'bg-gray-200 text-gray-600'
                }`}>
                  {index < currentStep ? <Check className="h-4 w-4" /> : index + 1}
                </div>
                {index < steps.length - 1 && (
                  <div className={`w-12 h-0.5 mx-2 ${
                    index < currentStep ? 'bg-green-500' : 'bg-gray-200'
                  }`} />
                )}
              </div>
            ))}
          </div>
          
          <p className="text-center text-muted-foreground mt-2">
            Passo {currentStep + 1} de {steps.length}: {steps[currentStep].title}
          </p>
        </CardHeader>
        
        <CardContent>
          <CurrentStepComponent 
            formData={formData} 
            updateFormData={updateFormData}
          />
          
          <div className="flex justify-between mt-6">
            <Button 
              variant="outline" 
              onClick={currentStep === 0 ? onCancel : handlePrevious}
              disabled={isLoading}
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              {currentStep === 0 ? 'Cancelar' : 'Anterior'}
            </Button>
            
            {currentStep === steps.length - 1 ? (
              <Button onClick={handleSubmit} disabled={isLoading}>
                {isLoading ? 'Salvando...' : (member ? 'Atualizar' : 'Cadastrar')}
                <Check className="h-4 w-4 ml-2" />
              </Button>
            ) : (
              <Button 
                onClick={handleNext}
                disabled={!isStepComplete(currentStep)}
              >
                Próximo
                <ChevronRight className="h-4 w-4 ml-2" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default MemberFormWizard;
