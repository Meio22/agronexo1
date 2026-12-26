import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface ExternalUser {
  id: string;
  user_id: string;
  contract_id: string;
  is_active: boolean;
  created_at: string;
  profiles: { name: string; email: string };
  contracts: { name: string };
}

const ExternalUsersTab = () => {
  const [externalUsers, setExternalUsers] = useState<ExternalUser[]>([]);

  useEffect(() => {
    fetchExternalUsers();
  }, []);

  const fetchExternalUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('external_users')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const enrichedData = await Promise.all(
        (data || []).map(async (user) => {
          const [profileData, contractData] = await Promise.all([
            supabase.from('profiles').select('name, email').eq('user_id', user.user_id).maybeSingle(),
            supabase.from('contracts').select('name').eq('id', user.contract_id).maybeSingle(),
          ]);

          return {
            ...user,
            profiles: profileData.data || { name: '', email: '' },
            contracts: contractData.data || { name: '' },
          };
        }),
      );

      setExternalUsers(enrichedData as ExternalUser[]);
    } catch (error) {
      console.error('Error fetching external users:', error);
      toast.error('Erro ao carregar usuários externos');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Usuários Externos</CardTitle>
        <p className="text-sm text-muted-foreground">
          A criação e edição de acessos agora é feita na aba "App do Cliente" dentro de cada contrato.
        </p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Contrato</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[140px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {externalUsers.map((user) => (
              <TableRow key={user.id}>
                <TableCell>{user.profiles?.name}</TableCell>
                <TableCell>{user.profiles?.email}</TableCell>
                <TableCell>{user.contracts?.name}</TableCell>
                <TableCell>
                  <Badge variant={user.is_active ? 'default' : 'secondary'}>
                    {user.is_active ? 'Ativo' : 'Inativo'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Link to={`/contracts/${user.contract_id}`}>
                    <Button variant="outline" size="sm">
                      <ExternalLink className="h-4 w-4 mr-2" />
                      Gerenciar
                    </Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
            {externalUsers.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Nenhum usuário externo cadastrado
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

export default ExternalUsersTab;
