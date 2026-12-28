// Regras da lista de membros: situação da CAF, área, produção e filtros por coluna.
import type { Member } from '@/types';
import { normalizeProductName } from '@/utils/productKey';

export type Tone = 'ok' | 'warn' | 'bad' | 'brand' | 'neutral';

export const CAF_WARN_DAYS = 60;
export type CafCode = 'ok' | 'vence' | 'vencida' | 'sem_validade' | 'sem_numero';

const dayNum = (d: string) => Math.round(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000);
export const dateOnlyBR = (d: string) => d.slice(0, 10).split('-').reverse().join('/');

export function cafStatus(
  m: Pick<Member, 'caf_dap_number' | 'caf_valid_until'>,
  today: string,
): { code: CafCode; label: string; tone: Tone } {
  if (!m.caf_dap_number?.trim()) return { code: 'sem_numero', label: 'Sem CAF', tone: 'bad' };
  if (!m.caf_valid_until) return { code: 'sem_validade', label: 'Validade não informada', tone: 'neutral' };
  const days = dayNum(m.caf_valid_until) - dayNum(today);
  if (days < 0) return { code: 'vencida', label: `Vencida em ${dateOnlyBR(m.caf_valid_until)}`, tone: 'bad' };
  if (days <= CAF_WARN_DAYS)
    return { code: 'vence', label: days === 0 ? 'Vence hoje' : `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`, tone: 'warn' };
  return { code: 'ok', label: `Ativa até ${dateOnlyBR(m.caf_valid_until)}`, tone: 'ok' };
}

export const POSSESSION_LABELS: Record<string, string> = {
  proprietario: 'Proprietário', assentado: 'Assentado', arrendatario: 'Arrendatário',
  parceiro: 'Parceiro', ocupante: 'Ocupante', comodatario: 'Comodatário',
};
/** No app do cooperado a posse é texto livre ("Proprietário"); aqui vira o mesmo código do cadastro. */
export const possessionKey = (v?: string | null) => normalizeProductName(v).replace(/ /g, '_');
export const possessionLabel = (v?: string | null) => POSSESSION_LABELS[possessionKey(v)] ?? v?.trim() ?? '';

export interface LandRow {
  id?: string;
  member_id: string;
  property_name: string | null;
  possession_type: string | null;
  cultivated_area: number | null;
  area_unit: string | null;
}

const UNIT_SHORT: Record<string, string> = { hectares: 'ha', metros_quadrados: 'm²', alqueires: 'alq.', acres: 'acres' };
export function areaText(l?: LandRow): string {
  if (l?.cultivated_area == null) return '';
  const unit = l.area_unit || 'hectares';
  return `${Number(l.cultivated_area).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${UNIT_SHORT[unit] ?? unit}`;
}
/** Alqueire muda de tamanho conforme a região, então não é convertido. */
export function areaInHectares(l?: LandRow): number | null {
  if (l?.cultivated_area == null) return null;
  const factor = { hectares: 1, metros_quadrados: 0.0001, acres: 0.404686 }[l.area_unit || 'hectares'];
  return factor === undefined ? null : Number(l.cultivated_area) * factor;
}

export type AppCode = 'usa' | 'criado' | 'sem';
export const APP_LABELS: Record<AppCode, string> = { usa: 'Usa o app', criado: 'Nunca entrou', sem: 'Sem acesso' };
export const appStatus = (m: Pick<Member, 'app_last_login_at' | 'app_password_set_at'>): AppCode =>
  m.app_last_login_at ? 'usa' : m.app_password_set_at ? 'criado' : 'sem';

export interface ProductRow { member_id: string; product_type: string; status?: string | null }

/** Produtos de cada membro, sem repetir nomes que só mudam em acento ou maiúsculas. */
export function productsByMember(rows: ProductRow[]): Map<string, string[]> {
  const names = new Map<string, string>();
  const keys = new Map<string, Set<string>>();
  for (const r of rows) {
    const key = normalizeProductName(r.product_type);
    if (!key || /rejeit|cancel|reject/i.test(r.status ?? '')) continue;
    if (!names.has(key)) names.set(key, r.product_type.trim());
    if (!keys.has(r.member_id)) keys.set(r.member_id, new Set());
    keys.get(r.member_id)!.add(key);
  }
  return new Map([...keys].map(([id, set]) =>
    [id, [...set].map((k) => names.get(k)!).sort((a, b) => a.localeCompare(b, 'pt-BR'))]));
}

export interface MemberExtras { land: Map<string, LandRow>; products: Map<string, string[]> }

export interface MemberFilters {
  registration: string; name: string; contact: string; place: string; project: string;
  possession: string; area: string; product: string; caf: string; app: string; status: string;
}
export const EMPTY_FILTERS: MemberFilters = {
  registration: '', name: '', contact: '', place: '', project: '',
  possession: '', area: '', product: '', caf: '', app: '', status: '',
};
export const NONE = '__nenhum';
export const CAF_TO_FIX = 'regularizar';

export const AREA_RANGES: Record<string, { label: string; test: (ha: number) => boolean }> = {
  a: { label: 'Até 2 ha', test: (h) => h <= 2 },
  b: { label: '2 a 5 ha', test: (h) => h > 2 && h <= 5 },
  c: { label: '5 a 10 ha', test: (h) => h > 5 && h <= 10 },
  d: { label: 'Mais de 10 ha', test: (h) => h > 10 },
};

const text = (...v: unknown[]) => normalizeProductName(v.filter(Boolean).join(' '));

export function matchesFilters(m: Member, x: MemberExtras | null, f: MemberFilters, today: string): boolean {
  const land = x?.land.get(m.id);
  const products = x?.products.get(m.id) ?? [];
  const caf = cafStatus(m, today).code;
  const ha = areaInHectares(land);
  const digits = f.contact.replace(/\D/g, '');
  return (
    (!f.registration || String(m.registration_number ?? '').includes(f.registration.trim())) &&
    (!f.name || text(m.name, land?.property_name).includes(text(f.name))) &&
    (!f.contact || text(m.email, m.phone, m.whatsapp).includes(text(f.contact)) ||
      (digits.length >= 3 && [m.phone, m.whatsapp].some((p) => (p ?? '').replace(/\D/g, '').includes(digits)))) &&
    (!f.place || text(m.communities?.name, m.city).includes(text(f.place))) &&
    (!f.project || (f.project === NONE ? !m.projects?.name : m.projects?.name === f.project)) &&
    (!f.possession || (f.possession === NONE ? !land?.possession_type : possessionKey(land?.possession_type) === f.possession)) &&
    (!f.area || (f.area === NONE ? land?.cultivated_area == null : ha !== null && !!AREA_RANGES[f.area]?.test(ha))) &&
    (!f.product || (f.product === NONE ? products.length === 0 : products.includes(f.product))) &&
    (!f.caf || (f.caf === CAF_TO_FIX ? caf !== 'ok' && caf !== 'sem_validade' : caf === f.caf)) &&
    (!f.app || appStatus(m) === f.app) &&
    (!f.status || m.status === f.status)
  );
}
