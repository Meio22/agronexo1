import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { API_SERVICES, ApiService } from '@/lib/apiUsage';

export type LimitForm = { service: ApiService; enabled: boolean; monthly_limit: number | null };

export const defaultLimits = (): LimitForm[] => API_SERVICES.map((s) => ({ service: s.key, enabled: true, monthly_limit: s.defaultLimit }));

export const LimitsEditor = ({ value, onChange }: { value: LimitForm[]; onChange: (v: LimitForm[]) => void }) => {
  const set = (i: number, patch: Partial<LimitForm>) => onChange(value.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-3">
      {value.map((l, i) => {
        const meta = API_SERVICES.find((s) => s.key === l.service)!;
        const unlimited = l.monthly_limit === null;
        return (
          <div key={l.service} className="border rounded-md p-3 grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-center">
            <div>
              <div className="font-medium text-sm">{meta.label}</div>
              <div className="text-xs text-muted-foreground">{meta.hint}</div>
            </div>
            <div className="flex items-center gap-2">
              <Input type="number" min={0} className="w-28" disabled={!l.enabled || unlimited}
                value={unlimited ? '' : l.monthly_limit ?? ''} placeholder={unlimited ? 'sem limite' : ''}
                onChange={(e) => set(i, { monthly_limit: e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0) })} />
              <span className="text-xs text-muted-foreground w-20">{meta.unit}{l.service === 'app_cooperado' ? '' : '/mês'}</span>
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={unlimited} disabled={!l.enabled}
                  onChange={(e) => set(i, { monthly_limit: e.target.checked ? null : meta.defaultLimit ?? 0 })} />
                sem limite
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={l.enabled} onCheckedChange={(v) => set(i, { enabled: v })} />
              <Label className="text-xs">{l.enabled ? 'Liberado' : 'Desligado'}</Label>
            </div>
          </div>
        );
      })}
    </div>
  );
};
