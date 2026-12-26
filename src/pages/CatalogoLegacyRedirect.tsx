import { useEffect, useState } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

/**
 * Legacy route: /catalogo/:organizationId (UUID).
 * Looks up the organization slug and redirects to /:slug/catalogo.
 */
const CatalogoLegacyRedirect = () => {
  const { organizationId } = useParams<{ organizationId: string }>();
  const [slug, setSlug] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!organizationId) {
      setSlug(null);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from('organizations')
        .select('slug')
        .eq('id', organizationId)
        .maybeSingle();
      setSlug((data as any)?.slug ?? null);
    })();
  }, [organizationId]);

  if (slug === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!slug) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-gray-700">Catálogo não encontrado</h2>
          <p className="text-gray-500">A cooperativa solicitada não existe.</p>
        </div>
      </div>
    );
  }

  return <Navigate to={`/${slug}/catalogo`} replace />;
};

export default CatalogoLegacyRedirect;
