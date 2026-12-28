import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Loader2, MapPin } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { useToast } from '@/hooks/use-toast';
import SearchResultCard from './SearchResultCard';

interface IBGEState { id: number; sigla: string; nome: string; }
interface IBGECity { id: number; nome: string; }

const ESTADOS_BR: { sigla: string; nome: string }[] = [
  { sigla: 'AC', nome: 'Acre' }, { sigla: 'AL', nome: 'Alagoas' }, { sigla: 'AP', nome: 'Amapá' },
  { sigla: 'AM', nome: 'Amazonas' }, { sigla: 'BA', nome: 'Bahia' }, { sigla: 'CE', nome: 'Ceará' },
  { sigla: 'DF', nome: 'Distrito Federal' }, { sigla: 'ES', nome: 'Espírito Santo' }, { sigla: 'GO', nome: 'Goiás' },
  { sigla: 'MA', nome: 'Maranhão' }, { sigla: 'MT', nome: 'Mato Grosso' }, { sigla: 'MS', nome: 'Mato Grosso do Sul' },
  { sigla: 'MG', nome: 'Minas Gerais' }, { sigla: 'PA', nome: 'Pará' }, { sigla: 'PB', nome: 'Paraíba' },
  { sigla: 'PR', nome: 'Paraná' }, { sigla: 'PE', nome: 'Pernambuco' }, { sigla: 'PI', nome: 'Piauí' },
  { sigla: 'RJ', nome: 'Rio de Janeiro' }, { sigla: 'RN', nome: 'Rio Grande do Norte' },
  { sigla: 'RS', nome: 'Rio Grande do Sul' }, { sigla: 'RO', nome: 'Rondônia' }, { sigla: 'RR', nome: 'Roraima' },
  { sigla: 'SC', nome: 'Santa Catarina' }, { sigla: 'SP', nome: 'São Paulo' }, { sigla: 'SE', nome: 'Sergipe' },
  { sigla: 'TO', nome: 'Tocantins' },
];

const LeadSearchForm = () => {
  const organizationId = useOrganizationId();
  const { toast } = useToast();
  const [estado, setEstado] = useState('');
  const [cidades, setCidades] = useState<IBGECity[]>([]);
  const [cidade, setCidade] = useState('');
  const [bairro, setBairro] = useState('');
  const [termo, setTermo] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loadingCoords, setLoadingCoords] = useState(false);

  useEffect(() => {
    if (!estado) { setCidades([]); setCidade(''); setCoords(null); return; }
    setLoadingCities(true);
    fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${estado}/municipios?orderBy=nome`)
      .then(r => r.json())
      .then(data => { setCidades(data); setLoadingCities(false); })
      .catch(() => setLoadingCities(false));
  }, [estado]);

  useEffect(() => {
    if (!cidade || !estado) { setCoords(null); return; }
    setLoadingCoords(true);
    const estadoNome = ESTADOS_BR.find(e => e.sigla === estado)?.nome || estado;
    fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cidade)},${encodeURIComponent(estadoNome)},Brazil&format=json&limit=1`, {
      headers: { 'Accept-Language': 'pt-BR' }
    })
      .then(r => r.json())
      .then(data => {
        if (data?.[0]) {
          setCoords({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
        }
        setLoadingCoords(false);
      })
      .catch(() => setLoadingCoords(false));
  }, [cidade, estado]);

  const handleSearch = async () => {
    if (!organizationId || !termo.trim()) {
      toast({ title: 'Atenção', description: 'Informe o termo de busca', variant: 'destructive' });
      return;
    }
    setSearching(true);
    setResults([]);
    try {
      const { data, error } = await supabase.functions.invoke('linkfy-prospeccao', {
        body: coords
          ? {
              organization_id: organizationId,
              query: termo,
              latitude: coords.lat,
              longitude: coords.lng,
            }
          : {
              organization_id: organizationId,
              query: termo,
              city: cidade,
              state: estado,
              neighborhood: bairro,
            },
      });
      if (error) {
        const corpo = await (error as any).context?.json?.().catch(() => null);
        throw new Error(corpo?.error || error.message);
      }
      if (data?.results) {
        setResults(data.results);
        toast({ title: `${data.results.length} resultado(s) encontrado(s)` });
      } else if (data?.error) {
        toast({ title: 'Erro', description: data.error, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Erro na busca', description: err.message || 'Tente novamente', variant: 'destructive' });
    }
    setSearching(false);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <MapPin className="h-5 w-5" /> Prospectar Leads
          </CardTitle>
          <CardDescription>
            Busque empresas no Google Maps para encontrar novos leads. Os resultados podem ser salvos diretamente no CRM.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <Label>Estado</Label>
              <Select value={estado} onValueChange={setEstado}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {ESTADOS_BR.map(e => (
                    <SelectItem key={e.sigla} value={e.sigla}>{e.sigla} - {e.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Cidade</Label>
              <Select value={cidade} onValueChange={setCidade} disabled={!estado || loadingCities}>
                <SelectTrigger><SelectValue placeholder={loadingCities ? 'Carregando...' : 'Selecione'} /></SelectTrigger>
                <SelectContent>
                  {cidades.map(c => (
                    <SelectItem key={c.id} value={c.nome}>{c.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Bairro (opcional)</Label>
              <Input value={bairro} onChange={e => setBairro(e.target.value)} placeholder="Ex: Centro" />
            </div>
            <div>
              <Label>Termo de busca</Label>
              <Input value={termo} onChange={e => setTermo(e.target.value)} placeholder="Ex: restaurantes, mercados" />
            </div>
          </div>
          <Button onClick={handleSearch} disabled={searching} className="gap-2">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {searching ? 'Buscando...' : 'Buscar'}
          </Button>
        </CardContent>
      </Card>

      {results.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {results.map((r, i) => (
            <SearchResultCard key={i} result={r} organizationId={organizationId!} />
          ))}
        </div>
      )}
    </div>
  );
};

export default LeadSearchForm;
