import React, { useState, useEffect } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useOrganizationId } from '@/hooks/useOrganizationId';

interface Member {
  id: string;
  name: string;
  cpf: string | null;
  whatsapp: string;
}

interface ContractProductMember {
  id: string;
  member_id: string;
  members?: Member;
}

interface ContractProductMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractProductId: string;
  productName: string;
}

const ContractProductMembersModal = ({
  isOpen,
  onClose,
  contractProductId,
  productName
}: ContractProductMembersModalProps) => {
  const [members, setMembers] = useState<Member[]>([]);
  const [linkedMember, setLinkedMember] = useState<ContractProductMember | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [productType, setProductType] = useState<string>('');
  const { toast } = useToast();
  const organizationId = useOrganizationId();

  useEffect(() => {
    if (isOpen) {
      fetchProductType();
      fetchLinkedMember();
    }
  }, [isOpen, contractProductId]);

  useEffect(() => {
    if (productType) {
      fetchMembers();
    }
  }, [productType]);

  const fetchProductType = async () => {
    try {
      const { data, error } = await supabase
        .from('contract_products')
        .select('product_type')
        .eq('id', contractProductId)
        .single();

      if (error) throw error;
      setProductType(data?.product_type || '');
    } catch (error) {
      console.error('Erro ao carregar tipo de produto:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar o tipo de produto",
        variant: "destructive"
      });
    }
  };

  const fetchMembers = async () => {
    if (!productType) return;
    
    try {
      const { data, error } = await supabase
        .from('members')
        .select(`
          id, 
          name, 
          cpf, 
          whatsapp,
          member_production!inner(product_type)
        `)
        .eq('status', 'active')
        .eq('member_production.product_type', productType)
        .order('name');

      if (error) throw error;
      
      // Remove duplicates based on member id
      const uniqueMembers = Array.from(
        new Map(data?.map(m => [m.id, m])).values()
      );
      
      setMembers(uniqueMembers);
    } catch (error) {
      console.error('Erro ao carregar membros:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os produtores",
        variant: "destructive"
      });
    }
  };

  const fetchLinkedMember = async () => {
    try {
      const { data, error } = await supabase
        .from('contract_product_members')
        .select(`
          id,
          member_id,
          members:member_id (
            id,
            name,
            cpf,
            whatsapp
          )
        `)
        .eq('contract_product_id', contractProductId)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      setLinkedMember(data || null);
      setSelectedMemberId(data?.member_id || '');
    } catch (error) {
      console.error('Erro ao carregar produtor vinculado:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar o produtor vinculado",
        variant: "destructive"
      });
    }
  };

  const handleSaveMember = async () => {
    if (!selectedMemberId) {
      toast({
        title: "Atenção",
        description: "Selecione um produtor",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);
    try {
      if (linkedMember) {
        // Update existing link
        const { error } = await supabase
          .from('contract_product_members')
          .update({ member_id: selectedMemberId })
          .eq('id', linkedMember.id);

        if (error) throw error;

        toast({
          title: "Sucesso",
          description: "Produtor atualizado com sucesso!"
        });
      } else {
        // Create new link
        const { error } = await supabase
          .from('contract_product_members')
          .insert([{
            contract_product_id: contractProductId,
            member_id: selectedMemberId,
            organization_id: organizationId
          }]);

        if (error) throw error;

        toast({
          title: "Sucesso",
          description: "Produtor vinculado com sucesso!"
        });
      }

      fetchLinkedMember();
    } catch (error) {
      console.error('Erro ao salvar produtor:', error);
      toast({
        title: "Erro",
        description: "Não foi possível salvar o produtor",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!linkedMember) return;
    if (!confirm('Tem certeza que deseja remover este produtor?')) return;

    try {
      const { error } = await supabase
        .from('contract_product_members')
        .delete()
        .eq('id', linkedMember.id);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Produtor removido com sucesso!"
      });

      setLinkedMember(null);
      setSelectedMemberId('');
    } catch (error) {
      console.error('Erro ao remover produtor:', error);
      toast({
        title: "Erro",
        description: "Não foi possível remover o produtor",
        variant: "destructive"
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Produtor do Produto: {productName}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="member">Produtor</Label>
            <Select 
              value={selectedMemberId} 
              onValueChange={setSelectedMemberId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione um produtor" />
              </SelectTrigger>
              <SelectContent>
                {members.map(member => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name} {member.cpf && `- CPF: ${member.cpf}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2 justify-end">
            {linkedMember && (
              <Button
                variant="outline"
                onClick={handleRemoveMember}
                disabled={isLoading}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Remover
              </Button>
            )}
            <Button 
              onClick={handleSaveMember} 
              disabled={isLoading || !selectedMemberId}
            >
              Salvar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ContractProductMembersModal;
