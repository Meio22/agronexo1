import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Coop, useAtualizarCobrancas } from '@/hooks/useCobrancas';
import { supabase } from '@/integrations/supabase/client';
import { faltaEndereco } from '@/lib/notaFiscal';

const CAMPOS = [['zip_code', 'CEP', true], ['address', 'Endereço', true], ['address_number', 'Número (S/N se não houver)', true], ['address_complement', 'Complemento', false], ['neighborhood', 'Bairro ou comunidade', true], ['city', 'Município', true], ['state', 'UF', true]] as const;

/** Completa o endereço da cooperativa sem sair da nota. Salva no cadastro da organização. */
export function EnderecoCoop({ coop }: { coop: Coop }) {
  const atualizar = useAtualizarCobrancas();
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(CAMPOS.map(([k]) => [k, coop[k] || ''])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const porCep = async (cep: string) => {
    const n = cep.replace(/\D/g, '');
    if (n.length !== 8) return;
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${n}/json/`)).json();
      // Só completa o que está vazio, para não apagar o que o gestor já escreveu
      if (!d.erro) setF((a) => ({ ...a, address: a.address || d.logradouro || '', neighborhood: a.neighborhood || d.bairro || '', city: a.city || d.localidade || '', state: a.state || d.uf || '' }));
    } catch { /* sem a busca do CEP, o gestor digita */ }
  };
  const salvar = async () => {
    const falta = faltaEndereco(f);
    if (falta.length) return setError(`Falta: ${falta.join(', ')}.`);
    setSaving(true); setError('');
    const { data, error: er } = await supabase.from('organizations').update(Object.fromEntries(CAMPOS.map(([k]) => [k, f[k].trim() || null])) as any).eq('id', coop.id).select('id');
    setSaving(false);
    if (er || !data?.length) return setError('Não foi possível salvar o endereço. Tente de novo.');
    toast.success('Endereço salvo no cadastro da cooperativa.');
    atualizar();
  };

  return (
    <div className="space-y-3 rounded-lg border border-destructive p-3">
      <p className="text-sm"><b>Complete o endereço de {coop.name}.</b> A prefeitura exige para emitir a nota. Falta: {faltaEndereco(coop).join(', ')}.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {CAMPOS.map(([k, n, obrig]) => <div key={k}><Label htmlFor={`en-${k}`}>{n}{obrig && ' *'}</Label><Input id={`en-${k}`} disabled={saving} maxLength={k === 'state' ? 2 : 200} value={f[k]} onChange={(e) => setF({ ...f, [k]: k === 'state' ? e.target.value.toUpperCase() : e.target.value })} onBlur={k === 'zip_code' ? (e) => porCep(e.target.value) : undefined} /></div>)}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="button" variant="outline" disabled={saving} onClick={salvar}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar endereço</Button>
    </div>
  );
}
