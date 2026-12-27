// Conferência da planilha de cooperados antes de gravar. Célula vazia nunca apaga o que já existe.
import type { Member } from '@/types';
import { normalizeProductName as norm } from '@/utils/productKey';
import { POSSESSION_LABELS, areaText, dateOnlyBR, possessionKey, possessionLabel, type LandRow } from './memberList';
import { parseDateBR, parseNumberBR, type ReviewRow, type SheetColumn, type SheetData } from './spreadsheet';

export const MEMBER_COLUMNS: SheetColumn[] = [
  { key: 'registration_number', label: 'Matrícula', aliases: ['Nº Matrícula'] },
  { key: 'name', label: 'Nome', aliases: ['Nome completo', 'Cooperado'] },
  { key: 'cpf', label: 'CPF' },
  { key: 'whatsapp', label: 'WhatsApp', aliases: ['Zap'] },
  { key: 'phone', label: 'Telefone', aliases: ['Celular'] },
  { key: 'email', label: 'Email', aliases: ['E-mail'] },
  { key: 'rg', label: 'RG' },
  { key: 'birth_date', label: 'Data de Nascimento', aliases: ['Nascimento'] },
  { key: 'street', label: 'Endereço', aliases: ['Rua'] },
  { key: 'number', label: 'Número' },
  { key: 'neighborhood', label: 'Bairro' },
  { key: 'city', label: 'Cidade', aliases: ['Município'] },
  { key: 'state', label: 'Estado', aliases: ['UF'] },
  { key: 'zip_code', label: 'CEP' },
  { key: 'community', label: 'Comunidade' },
  { key: 'caf_dap_number', label: 'CAF/DAP', aliases: ['CAF', 'DAP', 'Nº CAF/DAP', 'Número da CAF'] },
  { key: 'caf_valid_until', label: 'Validade da CAF', aliases: ['Validade CAF', 'Validade da CAF/DAP'] },
  { key: 'property_name', label: 'Propriedade', aliases: ['Nome da propriedade'] },
  { key: 'possession_type', label: 'Posse', aliases: ['Tipo de posse'] },
  { key: 'cultivated_area', label: 'Área cultivada', aliases: ['Área cultivada (ha)', 'Área plantada', 'Área plantada (ha)'] },
];
const LABEL = Object.fromEntries(MEMBER_COLUMNS.map((c) => [c.key, c.label]));

export interface MemberImport { id: string | null; member: Record<string, string | number>; land: Record<string, string | number>; landId: string | null }

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

export function isValidCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  return [9, 10].every((n) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(cpf[i]) * (n + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(cpf[n]);
  });
}
const formatCpf = (c: string) => `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;

export function reviewMembers(
  sheet: SheetData,
  members: Member[],
  land: Map<string, LandRow>,
  communities: { id: string; name: string }[],
): ReviewRow<MemberImport>[] {
  if (!sheet.found.has('name')) throw new Error('A planilha não tem a coluna Nome.');
  const seen = new Map<string, number>();

  return sheet.rows.map(({ line, cells }) => {
    const text = (k: string) => (cells[k] == null ? '' : String(cells[k]).trim());
    const name = text('name').replace(/\s+/g, ' ');
    const row: ReviewRow<MemberImport> = { line, title: name || `Linha ${line}`, kind: 'error', changes: [], notes: [], data: null };
    const fail = (msg: string) => ({ ...row, changes: [], notes: [msg] });

    // O Excel come os zeros à esquerda quando o CPF é número
    const cpf = text('cpf') && digits(typeof cells.cpf === 'number' ? String(cells.cpf).padStart(11, '0') : cells.cpf);
    if (cpf && !isValidCpf(cpf)) return fail(`CPF inválido: ${text('cpf')}.`);
    const reg = text('registration_number');
    if (reg && !/^\d{1,9}$/.test(reg)) return fail(`Matrícula inválida: ${reg}.`);

    const byCpf = cpf ? members.filter((m) => digits(m.cpf) === cpf) : [];
    const byReg = reg ? members.filter((m) => m.registration_number != null && Number(m.registration_number) === Number(reg)) : [];
    if (byCpf.length > 1 || (!byCpf.length && byReg.length > 1)) return fail('Mais de um membro já cadastrado com este CPF ou matrícula.');
    if (byCpf[0] && byReg.length && !byReg.includes(byCpf[0])) return fail(`O CPF é de ${byCpf[0].name}, mas a matrícula ${reg} é de ${byReg[0].name}.`);
    const found = byCpf[0] ?? byReg[0] ?? null;
    if (found && !byCpf[0]) {
      if (name && norm(found.name) !== norm(name)) return fail(`A matrícula ${reg} já é de ${found.name}.`);
      if (cpf && digits(found.cpf)) return fail(`A matrícula ${reg} é de ${found.name}, que tem outro CPF.`);
    }
    if (!found) {
      if (!name) return fail('Falta o nome.');
      const same = members.filter((m) => norm(m.name) === norm(name));
      if (same.length && (!cpf || same.some((m) => !digits(m.cpf))))
        return fail('Já existe um membro com este nome. Informe a matrícula dele, ou o CPF nos dois cadastros se forem pessoas diferentes.');
      if (same.length) row.notes.push('Já existe outro membro com este nome e CPF diferente.');
      if (!text('whatsapp')) return fail('Falta o WhatsApp, obrigatório para novos membros.');
    }

    const ids = [found && `id:${found.id}`, cpf && `cpf:${cpf}`, reg && `reg:${Number(reg)}`, !found && !cpf && !reg && `nome:${norm(name)}`].filter(Boolean) as string[];
    const repeated = ids.map((k) => seen.get(k)).find((l) => l !== undefined);
    if (repeated !== undefined) return fail(`Repete o membro da linha ${repeated}.`);
    ids.forEach((k) => seen.set(k, line));

    const data: MemberImport = { id: found?.id ?? null, member: {}, land: {}, landId: null };
    const oldLand = found ? land.get(found.id) : undefined;
    data.landId = oldLand?.id ?? null;
    const set = (target: 'member' | 'land', key: string, value: string | number, from: string, to: string, same: boolean) => {
      if (same) return;
      data[target][key] = value;
      row.changes.push({ label: LABEL[key] ?? key, from, to });
    };
    const old = (k: string) => String((found as unknown as Record<string, unknown> | null)?.[k] ?? '');

    if (name) {
      set('member', 'name', name, old('name'), name, old('name').trim() === name);
      if (found && norm(found.name) !== norm(name)) row.notes.push('O nome vai mudar. Confira se é a mesma pessoa.');
    }
    if (cpf) set('member', 'cpf', formatCpf(cpf), old('cpf'), formatCpf(cpf), digits(old('cpf')) === cpf);
    if (reg) set('member', 'registration_number', Number(reg), old('registration_number'), String(Number(reg)), old('registration_number') !== '' && Number(old('registration_number')) === Number(reg));
    for (const k of ['whatsapp', 'phone', 'zip_code']) {
      const v = text(k);
      if (v) set('member', k, v, old(k), v, digits(v) === digits(old(k)) && !!old(k));
    }
    const email = text('email').toLowerCase();
    if (email) {
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail(`E-mail inválido: ${email}.`);
      set('member', 'email', email, old('email'), email, old('email').trim().toLowerCase() === email);
    }
    for (const k of ['rg', 'street', 'number', 'neighborhood', 'city', 'state', 'caf_dap_number']) {
      const v = text(k);
      if (v) set('member', k, v, old(k), v, old(k).trim() === v);
    }
    for (const k of ['birth_date', 'caf_valid_until']) {
      if (!text(k)) continue;
      const d = parseDateBR(cells[k]);
      if (!d) return fail(`${LABEL[k]} inválida: ${text(k)}. Use dia/mês/ano.`);
      set('member', k, d, old(k) && dateOnlyBR(old(k)), dateOnlyBR(d), old(k).slice(0, 10) === d);
    }
    if (text('community')) {
      const c = communities.filter((x) => norm(x.name) === norm(text('community')));
      const from = found?.communities?.name ?? '';
      if (c.length === 1) set('member', 'community_id', c[0].id, from, c[0].name, found?.community_id === c[0].id);
      else if (norm(from) !== norm(text('community'))) row.notes.push(`Comunidade "${text('community')}" ${c.length ? 'está cadastrada mais de uma vez' : 'não está cadastrada'}; não será gravada.`);
    }
    if (text('property_name')) set('land', 'property_name', text('property_name'), oldLand?.property_name ?? '', text('property_name'), oldLand?.property_name?.trim() === text('property_name'));
    if (text('possession_type')) {
      const k = possessionKey(text('possession_type'));
      if (POSSESSION_LABELS[k]) set('land', 'possession_type', k, possessionLabel(oldLand?.possession_type), POSSESSION_LABELS[k], possessionKey(oldLand?.possession_type) === k);
      else if (k !== possessionKey(oldLand?.possession_type)) row.notes.push(`Posse "${text('possession_type')}" não é reconhecida; não será gravada.`);
    }
    if (text('cultivated_area') && text('cultivated_area') !== areaText(oldLand)) {
      const ha = parseNumberBR(typeof cells.cultivated_area === 'number' ? cells.cultivated_area : text('cultivated_area').replace(/\s*(ha|hectares?)$/i, ''));
      if (ha === null || ha < 0) return fail(`Área cultivada inválida: ${text('cultivated_area')}. Informe só o número, em hectares.`);
      if (oldLand?.area_unit && oldLand.area_unit !== 'hectares') return fail('A área deste membro está cadastrada em outra unidade. Altere pelo cadastro.');
      set('land', 'cultivated_area', ha, areaText(oldLand), `${ha.toLocaleString('pt-BR')} ha`, oldLand?.cultivated_area != null && Number(oldLand.cultivated_area) === ha);
    }

    row.title = found?.name ?? name;
    row.kind = !found ? 'new' : row.changes.length ? 'update' : 'same';
    row.data = data;
    return row;
  });
}
