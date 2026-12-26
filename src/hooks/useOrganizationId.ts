import { useOrganization } from '@/contexts/OrganizationContext';

/**
 * Simple hook to get the current organization ID for queries.
 * Returns null if no organization is selected.
 */
export function useOrganizationId(): string | null {
  const { currentOrganization } = useOrganization();
  return currentOrganization?.id ?? null;
}

/**
 * Hook that returns organization ID and loading state.
 * Useful for queries that need to wait for organization to load.
 */
export function useOrganizationQuery() {
  const { currentOrganization, loading } = useOrganization();
  
  return {
    organizationId: currentOrganization?.id ?? null,
    loading,
    hasOrganization: !!currentOrganization
  };
}
