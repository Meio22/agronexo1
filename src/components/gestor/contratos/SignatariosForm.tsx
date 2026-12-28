import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Acao, ACOES, Entrega, ENTREGAS, Signatario, Verificacao, VERIFICACOES } from '@/lib/contratoAssinatura';

export const novoSignatario = (): Signatario => ({ nome: '', email: '', telefone: '', cpf: '', acao: 'SIGN', entrega: 'email', verificacao: null, posicoes: [] });

export function SignatariosForm({ lista, emOrdem, onChange }: { lista: Signatario[]; emOrdem: boolean; onChange: (l: Signatario[]) => void }) {
  const mudar = (i: number, p: Partial<Signatario>) => onChange(lista.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const mover = (i: number, d: number) => { const l = [...lista]; [l[i], l[i + d]] = [l[i + d], l[i]]; onChange(l); };
  return (
    <div className="space-y-3">
      {lista.map((s, i) => {
        const fone = s.entrega === 'whatsapp' || s.entrega === 'sms' || s.verificacao === 'SMS';
        return (
          <fieldset key={i} className="rounded-lg border p-3">
            <legend className="sr-only">Signatário {i + 1}</legend>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium">{emOrdem ? `Ordem ${i + 1}` : `Signatário ${i + 1}`}</span>
              <div className="flex gap-1">
                {emOrdem && <><Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} aria-label={`Subir signatário ${i + 1}`} onClick={() => mover(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === lista.length - 1} aria-label={`Descer signatário ${i + 1}`} onClick={() => mover(i, 1)}><ArrowDown className="h-4 w-4" /></Button></>}
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" disabled={lista.length === 1} aria-label={`Remover signatário ${i + 1}`} onClick={() => onChange(lista.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor={`s-nome-${i}`}>Nome completo</Label><Input id={`s-nome-${i}`} value={s.nome} maxLength={150} onChange={(e) => mudar(i, { nome: e.target.value })} /></div>
              <div><Label htmlFor={`s-acao-${i}`}>O que vai fazer</Label><Select value={s.acao} onValueChange={(v) => mudar(i, { acao: v as Acao })}><SelectTrigger id={`s-acao-${i}`}><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ACOES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
              <div><Label htmlFor={`s-entrega-${i}`}>Recebe por</Label><Select value={s.entrega} onValueChange={(v) => mudar(i, { entrega: v as Entrega })}><SelectTrigger id={`s-entrega-${i}`}><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ENTREGAS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
              {s.entrega === 'email' && <div><Label htmlFor={`s-email-${i}`}>E-mail</Label><Input id={`s-email-${i}`} type="email" value={s.email ?? ''} maxLength={200} onChange={(e) => mudar(i, { email: e.target.value })} /></div>}
              {fone && <div><Label htmlFor={`s-fone-${i}`}>Celular com DDD{s.entrega === 'email' || s.entrega === 'link' ? ' (opcional)' : ''}</Label><Input id={`s-fone-${i}`} inputMode="tel" placeholder="(98) 99999-9999" value={s.telefone ?? ''} maxLength={20} onChange={(e) => mudar(i, { telefone: e.target.value })} /></div>}
              <div><Label htmlFor={`s-cpf-${i}`}>CPF (opcional)</Label><Input id={`s-cpf-${i}`} inputMode="numeric" placeholder="Só este CPF poderá assinar" value={s.cpf ?? ''} maxLength={14} onChange={(e) => mudar(i, { cpf: e.target.value })} /></div>
              <div><Label htmlFor={`s-ver-${i}`}>Verificação extra (usa créditos)</Label><Select value={s.verificacao ?? 'nenhuma'} onValueChange={(v) => mudar(i, { verificacao: v === 'nenhuma' ? null : v as Verificacao })}><SelectTrigger id={`s-ver-${i}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="nenhuma">Nenhuma</SelectItem>{Object.entries(VERIFICACOES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            </div>
            {s.posicoes.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{s.posicoes.length === 1 ? '1 campo posicionado' : `${s.posicoes.length} campos posicionados`} no papel</p>}
          </fieldset>
        );
      })}
      <Button type="button" variant="outline" size="sm" disabled={lista.length >= 30} onClick={() => onChange([...lista, novoSignatario()])}><Plus className="mr-2 h-4 w-4" />Adicionar signatário</Button>
    </div>
  );
}
