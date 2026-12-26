import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserPlus, Phone, MapPin, Globe, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatCNPJ } from '@/lib/cnpj-utils';

interface SearchResultCardProps {
  result: {
    title?: string;
    name?: string;
    phone?: string;
    phone_number?: string;
    address?: string;
    full_address?: string;
    website?: string;
    rating?: number;
    reviewsCount?: number;
    category?: string;
    type?: string;
    location?: { lat?: number; lng?: number };
    latitude?: number;
    longitude?: number;
    place_id?: string;
  };
  organizationId: string;
}

const SearchResultCard = ({ result, organizationId }: SearchResultCardProps) => {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [cnpjData, setCnpjData] = useState<any>(null);

  const name = result.name || result.title || 'Sem nome';
  const phone = (result.phone || result.phone_number || '').replace(/\D/g, '');
  const address = result.address || result.full_address || '';
  const category = result.type || result.category || '';
  const lat = result.location?.lat || result.latitude;
  const lng = result.location?.lng || result.longitude;

  const saveLead = async () => {
    setSaving(true);
    const { error } = await supabase.from('crm_leads').insert({
      organization_id: organizationId,
      nome: cnpjData?.razao_social || name,
      empresa_contato: name,
      telefone: phone,
      whatsapp: phone,
      email: cnpjData?.email || '',
      cnpj: cnpjData?.cnpj || '',
      cidade: cnpjData?.municipio || '',
      estado: cnpjData?.uf || '',
      cep: cnpjData?.cep || '',
      latitude: lat,
      longitude: lng,
      origem: 'linkfy',
      observacoes: category,
      endereco: { address },
    });
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao salvar lead', variant: 'destructive' });
    } else {
      toast({ title: 'Lead salvo!' });
      setSaved(true);
    }
    setSaving(false);
  };

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4 space-y-3">
        <div>
          <h3 className="font-semibold text-sm line-clamp-1">{name}</h3>
          {category && (
            <Badge variant="outline" className="text-xs mt-1">{category}</Badge>
          )}
        </div>

        {address && (
          <p className="text-xs text-muted-foreground flex items-start gap-1">
            <MapPin className="h-3 w-3 mt-0.5 shrink-0" />
            <span className="line-clamp-2">{address}</span>
          </p>
        )}

        {phone && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Phone className="h-3 w-3" /> {result.phone || result.phone_number}
          </p>
        )}

        {result.website && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Globe className="h-3 w-3" />
            <a href={result.website} target="_blank" rel="noopener" className="hover:underline truncate">{result.website}</a>
          </p>
        )}

        {result.rating && (
          <p className="text-xs">⭐ {result.rating} {result.reviewsCount ? `(${result.reviewsCount})` : ''}</p>
        )}

        {cnpjData && (
          <div className="bg-muted/50 rounded p-2 text-xs space-y-1">
            <p><strong>Razão Social:</strong> {cnpjData.razao_social}</p>
            <p><strong>CNPJ:</strong> {formatCNPJ(cnpjData.cnpj)}</p>
            <p><strong>Situação:</strong> {cnpjData.situacao_cadastral}</p>
          </div>
        )}

        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={saveLead}
            disabled={saving || saved}
            className="flex-1 gap-1"
            variant={saved ? 'outline' : 'default'}
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-3 w-3" />}
            {saved ? 'Salvo' : 'Salvar Lead'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default SearchResultCard;
