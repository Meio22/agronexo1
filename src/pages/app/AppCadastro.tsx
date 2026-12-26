import { useCallback, useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface Dependent {
  name: string;
  cpf?: string;
  birth_date?: string;
  relationship?: string;
}

const emptyMember = {
  name: '', email: '', cpf: '', rg: '', birth_date: '', mother_name: '', marital_status: '',
  phone: '', whatsapp: '', caf_dap_number: '',
  zip_code: '', street: '', number: '', neighborhood: '', city: '', state: '',
  bank_name: '', bank_code: '', branch: '', account_number: '', account_type: '',
  account_holder_name: '', pix_key: '', pix_key_type: '',
};

const emptySpouse = { name: '', cpf: '', rg: '', birth_date: '', phone: '', mother_name: '' };

const emptyLand = {
  property_name: '', property_location: '', property_registration_number: '', possession_type: '',
  total_area: '', productive_area: '', cultivated_area: '', area_unit: 'ha',
};

const MARITAL = ['Solteiro(a)', 'Casado(a)', 'União Estável', 'Divorciado(a)', 'Viúvo(a)'];
const PIX_TYPES = ['CPF', 'CNPJ', 'E-mail', 'Telefone', 'Aleatória'];
const ACCOUNT_TYPES = ['Corrente', 'Poupança'];

export default function AppCadastro() {
  const { call } = useMemberAppApi();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<any>(null);
  const [member, setMember] = useState({ ...emptyMember });
  const [spouse, setSpouse] = useState({ ...emptySpouse });
  const [land, setLand] = useState({ ...emptyLand });
  const [dependents, setDependents] = useState<Dependent[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await call('profile');
      const src = { ...(res.member || {}), ...(res.pending?.payload?.member || {}) };
      setMember({ ...emptyMember, ...Object.fromEntries(
        Object.keys(emptyMember).map((k) => [k, src[k] ?? '']),
      ) } as typeof emptyMember);

      const sSrc = { ...(res.spouse || {}), ...(res.pending?.payload?.spouse || {}) };
      setSpouse({ ...emptySpouse, ...Object.fromEntries(
        Object.keys(emptySpouse).map((k) => [k, sSrc[k] ?? '']),
      ) } as typeof emptySpouse);

      const lSrc = { ...(res.land || {}), ...(res.pending?.payload?.land || {}) };
      setLand({ ...emptyLand, ...Object.fromEntries(
        Object.keys(emptyLand).map((k) => [k, lSrc[k] ?? (k === 'area_unit' ? 'ha' : '')]),
      ) } as typeof emptyLand);

      const deps = res.pending?.payload?.dependents || res.dependents || [];
      setDependents(deps.map((d: any) => ({
        name: d.name || '', cpf: d.cpf || '', birth_date: d.birth_date || '', relationship: d.relationship || '',
      })));
      setPending(res.pending || null);
    } catch (e: any) {
      toast.error(e.message);
    }
    setLoading(false);
  }, [call]);

  useEffect(() => { load(); }, [load]);

  const lookupCep = async (cep: string) => {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data?.erro) return;
      setMember((m) => ({
        ...m,
        street: data.logradouro || m.street,
        neighborhood: data.bairro || m.neighborhood,
        city: data.localidade || m.city,
        state: data.uf || m.state,
      }));
    } catch { /* silencioso */ }
  };

  const save = async () => {
    if (!member.name.trim()) { toast.error('Informe seu nome completo'); return; }
    setSaving(true);
    try {
      await call('profile', {
        method: 'POST',
        body: {
          member,
          spouse,
          land,
          dependents: dependents.filter((d) => d.name.trim()),
        },
      });
      toast.success('Enviado para análise da cooperativa');
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
    setSaving(false);
  };

  const cancelPending = async () => {
    try {
      await call('profile', { method: 'DELETE' });
      toast.success('Solicitação cancelada');
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  const field = (label: string, key: keyof typeof member, type = 'text') => (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input
        type={type}
        value={(member as any)[key] || ''}
        onChange={(e) => setMember({ ...member, [key]: e.target.value })}
        onBlur={key === 'zip_code' ? (e) => lookupCep(e.target.value) : undefined}
      />
    </div>
  );

  return (
    <MemberAppLayout title="Meu Cadastro">
      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : (
        <>
          {pending && (
            <Card className="mb-4 border-yellow-400">
              <CardContent className="p-4 flex items-start gap-3">
                <Clock className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="text-sm font-medium">Aguardando aprovação</div>
                  <p className="text-xs text-muted-foreground">
                    Suas alterações foram enviadas e estão em análise pela cooperativa. Você pode editar novamente
                    (substitui a solicitação) ou cancelar.
                  </p>
                  <Button size="sm" variant="outline" className="mt-2" onClick={cancelPending}>
                    Cancelar solicitação
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Accordion type="multiple" defaultValue={['pessoais']} className="space-y-2">
            <AccordionItem value="pessoais" className="border rounded-xl px-3 bg-card">
              <AccordionTrigger className="text-sm font-semibold">Dados pessoais e contato</AccordionTrigger>
              <AccordionContent className="grid grid-cols-1 gap-3 pb-4">
                {field('Nome completo', 'name')}
                {field('CPF', 'cpf')}
                {field('RG', 'rg')}
                {field('Data de nascimento', 'birth_date', 'date')}
                {field('Nome da mãe', 'mother_name')}
                <div>
                  <Label className="text-xs">Estado civil</Label>
                  <Select value={member.marital_status || ''} onValueChange={(v) => setMember({ ...member, marital_status: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {MARITAL.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {field('Telefone', 'phone')}
                {field('WhatsApp', 'whatsapp')}
                {field('E-mail', 'email', 'email')}
                {field('Nº CAF/DAP', 'caf_dap_number')}
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="endereco" className="border rounded-xl px-3 bg-card">
              <AccordionTrigger className="text-sm font-semibold">Endereço</AccordionTrigger>
              <AccordionContent className="grid grid-cols-1 gap-3 pb-4">
                {field('CEP', 'zip_code')}
                {field('Rua', 'street')}
                {field('Número', 'number')}
                {field('Bairro', 'neighborhood')}
                {field('Cidade', 'city')}
                {field('UF', 'state')}
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="banco" className="border rounded-xl px-3 bg-card">
              <AccordionTrigger className="text-sm font-semibold">Dados bancários e PIX</AccordionTrigger>
              <AccordionContent className="grid grid-cols-1 gap-3 pb-4">
                {field('Banco', 'bank_name')}
                {field('Código do banco', 'bank_code')}
                {field('Agência', 'branch')}
                {field('Conta', 'account_number')}
                <div>
                  <Label className="text-xs">Tipo de conta</Label>
                  <Select value={member.account_type || ''} onValueChange={(v) => setMember({ ...member, account_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {field('Titular da conta', 'account_holder_name')}
                {field('Chave PIX', 'pix_key')}
                <div>
                  <Label className="text-xs">Tipo da chave PIX</Label>
                  <Select value={member.pix_key_type || ''} onValueChange={(v) => setMember({ ...member, pix_key_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {PIX_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="familia" className="border rounded-xl px-3 bg-card">
              <AccordionTrigger className="text-sm font-semibold">Família e terra</AccordionTrigger>
              <AccordionContent className="grid grid-cols-1 gap-3 pb-4">
                <div className="text-xs font-semibold text-muted-foreground">Cônjuge</div>
                {(['name', 'cpf', 'rg', 'birth_date', 'phone', 'mother_name'] as const).map((k) => (
                  <div key={k}>
                    <Label className="text-xs">
                      {{ name: 'Nome', cpf: 'CPF', rg: 'RG', birth_date: 'Data de nascimento', phone: 'Telefone', mother_name: 'Nome da mãe' }[k]}
                    </Label>
                    <Input
                      type={k === 'birth_date' ? 'date' : 'text'}
                      value={spouse[k] || ''}
                      onChange={(e) => setSpouse({ ...spouse, [k]: e.target.value })}
                    />
                  </div>
                ))}

                <div className="flex items-center justify-between mt-2">
                  <div className="text-xs font-semibold text-muted-foreground">Dependentes</div>
                  <Button size="sm" variant="outline" onClick={() => setDependents([...dependents, { name: '' }])}>
                    <Plus className="h-4 w-4 mr-1" /> Adicionar
                  </Button>
                </div>
                {dependents.map((d, i) => (
                  <div key={i} className="border rounded-lg p-3 space-y-2">
                    <div className="flex justify-end">
                      <Button size="icon" variant="ghost" onClick={() => setDependents(dependents.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Input placeholder="Nome" value={d.name} onChange={(e) => {
                      const n = [...dependents]; n[i] = { ...d, name: e.target.value }; setDependents(n);
                    }} />
                    <Input placeholder="CPF" value={d.cpf || ''} onChange={(e) => {
                      const n = [...dependents]; n[i] = { ...d, cpf: e.target.value }; setDependents(n);
                    }} />
                    <Input type="date" value={d.birth_date || ''} onChange={(e) => {
                      const n = [...dependents]; n[i] = { ...d, birth_date: e.target.value }; setDependents(n);
                    }} />
                    <Input placeholder="Parentesco" value={d.relationship || ''} onChange={(e) => {
                      const n = [...dependents]; n[i] = { ...d, relationship: e.target.value }; setDependents(n);
                    }} />
                  </div>
                ))}

                <div className="text-xs font-semibold text-muted-foreground mt-2">Propriedade</div>
                {(['property_name', 'property_location', 'property_registration_number', 'possession_type', 'total_area', 'productive_area', 'cultivated_area'] as const).map((k) => (
                  <div key={k}>
                    <Label className="text-xs">
                      {{
                        property_name: 'Nome da propriedade',
                        property_location: 'Localização',
                        property_registration_number: 'Matrícula do imóvel',
                        possession_type: 'Tipo de posse',
                        total_area: 'Área total (ha)',
                        productive_area: 'Área produtiva (ha)',
                        cultivated_area: 'Área cultivada (ha)',
                      }[k]}
                    </Label>
                    <Input
                      type={k.endsWith('_area') ? 'number' : 'text'}
                      inputMode={k.endsWith('_area') ? 'decimal' : undefined}
                      value={(land as any)[k] || ''}
                      onChange={(e) => setLand({ ...land, [k]: e.target.value })}
                    />
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <Button className="w-full h-12 mt-4 mb-6" onClick={save} disabled={saving}>
            {saving ? 'Enviando...' : 'Enviar para análise'}
          </Button>
        </>
      )}
    </MemberAppLayout>
  );
}
