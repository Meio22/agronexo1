
import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface BankInfoStepProps {
  formData: any;
  updateFormData: (data: any) => void;
}

const BankInfoStep = ({ formData, updateFormData }: BankInfoStepProps) => {
  const handleInputChange = (field: string, value: string) => {
    updateFormData({ [field]: value });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Informações Bancárias</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="bank_name">Nome do Banco</Label>
            <Input
              id="bank_name"
              value={formData.bank_name || ''}
              onChange={(e) => handleInputChange('bank_name', e.target.value)}
              placeholder="Ex: Banco do Brasil"
            />
          </div>

          <div>
            <Label htmlFor="bank_code">Código do Banco</Label>
            <Input
              id="bank_code"
              value={formData.bank_code || ''}
              onChange={(e) => handleInputChange('bank_code', e.target.value)}
              placeholder="Ex: 001"
            />
          </div>

          <div>
            <Label htmlFor="branch">Agência</Label>
            <Input
              id="branch"
              value={formData.branch || ''}
              onChange={(e) => handleInputChange('branch', e.target.value)}
              placeholder="Ex: 1234-5"
            />
          </div>

          <div>
            <Label htmlFor="account_number">Número da Conta</Label>
            <Input
              id="account_number"
              value={formData.account_number || ''}
              onChange={(e) => handleInputChange('account_number', e.target.value)}
              placeholder="Ex: 12345-6"
            />
          </div>

          <div>
            <Label htmlFor="account_type">Tipo da Conta</Label>
            <Select 
              value={formData.account_type || ''} 
              onValueChange={(value) => handleInputChange('account_type', value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="corrente">Conta Corrente</SelectItem>
                <SelectItem value="poupanca">Conta Poupança</SelectItem>
                <SelectItem value="salario">Conta Salário</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="account_holder_name">Nome do Titular</Label>
            <Input
              id="account_holder_name"
              value={formData.account_holder_name || ''}
              onChange={(e) => handleInputChange('account_holder_name', e.target.value)}
              placeholder="Nome completo do titular"
            />
          </div>
        </div>

        <div className="border-t pt-4">
          <h3 className="text-lg font-medium mb-3">Informações PIX</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="pix_key_type">Tipo da Chave PIX</Label>
              <Select 
                value={formData.pix_key_type || ''} 
                onValueChange={(value) => handleInputChange('pix_key_type', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cpf">CPF</SelectItem>
                  <SelectItem value="cnpj">CNPJ</SelectItem>
                  <SelectItem value="email">E-mail</SelectItem>
                  <SelectItem value="telefone">Telefone</SelectItem>
                  <SelectItem value="aleatoria">Chave Aleatória</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="pix_key">Chave PIX</Label>
              <Input
                id="pix_key"
                value={formData.pix_key || ''}
                onChange={(e) => handleInputChange('pix_key', e.target.value)}
                placeholder="Digite a chave PIX"
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default BankInfoStep;
