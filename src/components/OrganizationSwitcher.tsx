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
      <div className="flex min-w-0 items-center gap-2 py-2 text-sm font-medium leading-tight sm:px-3">
        <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 break-words">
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
      <SelectTrigger className="h-auto min-h-10 w-auto min-w-0 gap-2 border-none bg-transparent px-0 text-left leading-tight hover:bg-accent sm:px-3 [&>svg]:shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 break-words">
            <SelectValue placeholder="Selecionar cooperativa">{currentOrganization?.name}</SelectValue>
          </span>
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
