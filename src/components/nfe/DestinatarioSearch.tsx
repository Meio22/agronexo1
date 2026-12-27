import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { formatarDocumento, normalizarDocumento } from '@/lib/documento';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { Search } from 'lucide-react';

export interface DestinatarioRecord {
  id: string;
  nome: string;
  documento: string | null;
  documento_tipo: string | null;
  ie: string | null;
  telefone: string | null;
  email: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  codigo_municipio: string | null;
  uf: string | null;
  cep: string | null;
}

interface Props {
  onSelect: (d: DestinatarioRecord) => void;
  refreshKey?: number;
}

export const DestinatarioSearch: React.FC<Props> = ({ onSelect, refreshKey }) => {
  const organizationId = useOrganizationId();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<DestinatarioRecord[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!organizationId) return;
    (async () => {
      const { data } = await supabase
        .from('nfe_destinatarios')
        .select('*')
        .eq('organization_id', organizationId)
        .order('nome');
      setList((data as any) || []);
    })();
  }, [organizationId, refreshKey]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) => d.nome.toLowerCase().includes(q) || (!!normalizarDocumento(q) && normalizarDocumento(d.documento).includes(normalizarDocumento(q)))
    );
  }, [list, query]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="gap-2">
          <Search className="h-4 w-4" /> Buscar destinatário cadastrado
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Buscar por nome ou documento..." value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>Nenhum destinatário cadastrado.</CommandEmpty>
            <CommandGroup>
              {filtered.map((d) => (
                <CommandItem
                  key={d.id}
                  value={d.id}
                  onSelect={() => {
                    onSelect(d);
                    setOpen(false);
                  }}
                >
                  <div className="flex flex-col">
                    <span className="font-medium">{d.nome}</span>
                    <span className="text-xs text-muted-foreground">{d.documento ? formatarDocumento(d.documento) : 'Sem documento'}</span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
