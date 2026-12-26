import { useAppOrg } from "@/contexts/AppOrgContext";
import AppOrgNotFound from "@/pages/app/AppOrgNotFound";

/**
 * Gates every /app/* route on a successfully resolved cooperative.
 * - Loading: shows spinner.
 * - Missing slug or unknown slug: shows AppOrgNotFound.
 * - Network failure: lets children render (offline-friendly if cache exists).
 */
export default function OrganizationResolver({ children }: { children: React.ReactNode }) {
  const { org, loading, error } = useAppOrg();

  if (loading && !org) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Carregando cooperativa...
      </div>
    );
  }

  if (!org && (error === "not_found" || error === "no_slug")) {
    return <AppOrgNotFound reason={error} />;
  }

  return <>{children}</>;
}
