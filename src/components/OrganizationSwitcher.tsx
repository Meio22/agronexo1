import React from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Building2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export const OrganizationSwitcher = () => {
  const { 
    currentOrganization, 
    userOrganizations, 
    loading, 
    switchOrganization 
  } = useOrganization();

  if (loading) {
    return <Skeleton className="h-9 w-[180px]" />;
  }

  if (userOrganizations.length === 0) {
    return null;
  }

  // If user has only one organization, just show the name
  if (userOrganizations.length === 1) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 text-sm font-medium">
        <Building2 className="h-4 w-4 text-muted-foreground" />
        <span className="truncate max-w-[150px]">
          {currentOrganization?.name}
        </span>
      </div>
    );
  }

  return (
    <Select
      value={currentOrganization?.id}
      onValueChange={switchOrganization}
    >
      <SelectTrigger className="w-[180px] border-none bg-transparent hover:bg-accent">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          <SelectValue placeholder="Selecionar cooperativa" />
        </div>
      </SelectTrigger>
      <SelectContent>
        {userOrganizations.map((uo) => (
          <SelectItem key={uo.organization_id} value={uo.organization_id}>
            <div className="flex flex-col">
              <span>{uo.organization.name}</span>
              <span className="text-xs text-muted-foreground capitalize">
                {uo.role}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
