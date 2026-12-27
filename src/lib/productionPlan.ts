// Previsão mensal: rascunho de edição, totais e importação. Nunca mexe em member_production (colheita).
import { normalizeProductName as norm, normalizeUnit } from '@/utils/productKey';
import { parseNumberBR, type ReviewRow, type SheetColumn, type SheetData } from './spreadsheet';

export const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export interface PlanRow { member_id: string; product_type: string; month: number; estimated_quantity: number; unit: string | null }
export interface PlanMember { id: string; name: string; registration_number: number | string | null; status?: string | null }
export interface PlanProduct { name: string; unit: string }
export interface PlanCell { member_id: string; product_type: string; month: number; unit: string; quantity: number }

export interface PlanLine {
  key: string; member_id: string; member_name: string; registration: string;
  product_type: string; unit: string; months: number[]; total: number;
}
export const lineKey = (memberId: string, product: string) => `${memberId}|${product}`;
export const cellKey = (line: string, month: number) => `${month}|${line}`;

export interface NewLine { member_id: string; product_type: string; unit: string }
/** Texto digitado em cada célula ainda não gravada. */
export type Draft = Record<string, string>;

/** Célula vazia vale zero; texto inválido ou negativo devolve null. */
export function draftQuantity(text: string): number | null {
  if (!text.trim()) return 0;
  const n = parseNumberBR(text);
  return n === null || n < 0 ? null : n;
}

export function buildLines(rows: PlanRow[], added: NewLine[], draft: Draft, members: Map<string, PlanMember>): PlanLine[] {
  const lines = new Map<string, PlanLine>();
  const line = (r: NewLine) => {
    const key = lineKey(r.member_id, r.product_type);
    let l = lines.get(key);
    if (!l) {
      const m = members.get(r.member_id);
      l = { key, member_id: r.member_id, member_name: m?.name ?? '—', registration: String(m?.registration_number ?? ''), product_type: r.product_type, unit: r.unit, months: Array(12).fill(0), total: 0 };
      lines.set(key, l);
    }
    return l;
  };
  for (const r of rows) line({ ...r, unit: r.unit || 'kg' }).months[r.month - 1] = Number(r.estimated_quantity || 0);
  added.forEach(line);
  for (const l of lines.values()) {
    l.months = l.months.map((v, i) => draftQuantity(draft[cellKey(l.key, i + 1)] ?? String(v)) ?? v);
    l.total = l.months.reduce((a, b) => a + b, 0);
  }
  return [...lines.values()];
}

export function changedCells(lines: PlanLine[], draft: Draft): PlanCell[] {
  return lines.flatMap((l) => l.months.flatMap((quantity, i) =>
    cellKey(l.key, i + 1) in draft ? [{ member_id: l.member_id, product_type: l.product_type, month: i + 1, unit: l.unit, quantity }] : []));
}

export interface PlanGroup { key: string; title: string; registration: string; unit: string | null; months: number[]; total: number; lines: PlanLine[] }

/** Agrupa por cooperado ou por produto (nome + unidade). unit null = unidades diferentes, que não se somam. */
export function groupLines(lines: PlanLine[], by: 'member' | 'product'): PlanGroup[] {
  const groups = new Map<string, PlanGroup>();
  for (const l of lines) {
    const key = by === 'member' ? l.member_id : `${norm(l.product_type)}|${normalizeUnit(l.unit)}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, title: by === 'member' ? l.member_name : l.product_type, registration: by === 'member' ? l.registration : '', unit: l.unit, months: Array(12).fill(0), total: 0, lines: [] };
      groups.set(key, g);
    }
    if (g.unit !== null && normalizeUnit(g.unit) !== normalizeUnit(l.unit)) g.unit = null;
    l.months.forEach((v, i) => { g!.months[i] += v; });
    g.total += l.total;
    g.lines.push(l);
  }
  const name = (l: PlanLine) => (by === 'member' ? l.product_type : l.member_name);
  for (const g of groups.values()) g.lines.sort((a, b) => name(a).localeCompare(name(b), 'pt-BR'));
  return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}

export const PLAN_COLUMNS: SheetColumn[] = [
  { key: 'year', label: 'Ano' },
  { key: 'registration', label: 'Matrícula', aliases: ['Nº Matrícula', 'Numero da matrícula'] },
  { key: 'member', label: 'Cooperado', aliases: ['Nome', 'Produtor', 'Membro', 'Nome completo'] },
  { key: 'product', label: 'Produto', aliases: ['Cultura'] },
  { key: 'unit', label: 'Unidade', aliases: ['Unid.', 'Unid', 'Un'] },
  ...MONTHS.map((label, i) => ({ key: `m${i + 1}`, label, aliases: [MONTH_NAMES[i]] })),
];

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export function reviewPlan(sheet: SheetData, year: number, rows: PlanRow[], members: PlanMember[], products: PlanProduct[]): ReviewRow<PlanCell[]>[] {
  if (!sheet.found.has('product')) throw new Error('A planilha não tem a coluna Produto.');
  if (!sheet.found.has('member') && !sheet.found.has('registration')) throw new Error('A planilha precisa da coluna Matrícula ou Cooperado.');
  if (!MONTHS.some((_, i) => sheet.found.has(`m${i + 1}`))) throw new Error('A planilha não tem nenhuma coluna de mês (Jan a Dez).');
  const current = buildLines(rows, [], {}, new Map(members.map((m) => [m.id, m])));
  const seen = new Map<string, number>();
  const out: ReviewRow<PlanCell[]>[] = [];

  for (const { line, cells } of sheet.rows) {
    const months = MONTHS.map((_, i) => cells[`m${i + 1}`] ?? null);
    const name = String(cells.member ?? '').trim();
    // Linhas de total do arquivo exportado e linhas do modelo não preenchidas
    if (norm(name) === 'total' || (cells.product == null && months.every((v) => v === null))) continue;
    const product = String(cells.product ?? '').trim();
    const row: ReviewRow<PlanCell[]> = { line, title: [name || `Matrícula ${cells.registration ?? '?'}`, product].filter(Boolean).join(' · '), kind: 'error', changes: [], notes: [], data: null };
    out.push(row);
    const fail = (msg: string) => { row.notes = [msg]; };

    if (cells.year != null && parseNumberBR(cells.year) !== year) { fail(`A linha é do ano ${cells.year}, mas a tela está em ${year}.`); continue; }
    if (!product) { fail('Falta o produto.'); continue; }
    const reg = cells.registration == null ? '' : String(cells.registration).replace(/^0+(?=\d)/, '');
    const matches = reg
      ? members.filter((m) => String(m.registration_number ?? '') === reg)
      : members.filter((m) => name && norm(m.name) === norm(name));
    if (matches.length !== 1) {
      fail(matches.length ? 'Mais de um cooperado com estes dados. Informe a matrícula.' : reg ? `Não existe cooperado com a matrícula ${reg}.` : name ? 'Cooperado não encontrado. Confira o nome ou informe a matrícula.' : 'Falta a matrícula ou o nome do cooperado.');
      continue;
    }
    const member = matches[0];
    if (reg && name && norm(member.name) !== norm(name)) { fail(`A matrícula ${reg} é de ${member.name}, não de ${name}.`); continue; }

    const existing = current.filter((l) => l.member_id === member.id && norm(l.product_type) === norm(product));
    if (existing.length > 1) { fail('Este produto aparece duas vezes na previsão do cooperado, com grafias diferentes. Ajuste na tela.'); continue; }
    const sheetUnit = String(cells.unit ?? '').trim();
    if (existing[0] && sheetUnit && normalizeUnit(existing[0].unit) !== normalizeUnit(sheetUnit)) {
      fail(`A previsão atual está em ${existing[0].unit} e a planilha em ${sheetUnit}.`); continue;
    }
    const sameName = products.filter((p) => norm(p.name) === norm(product));
    const catalog = sameName.find((p) => normalizeUnit(p.unit) === normalizeUnit(sheetUnit)) ?? sameName[0];
    const productType = existing[0]?.product_type ?? catalog?.name ?? product;
    const unit = existing[0]?.unit ?? (sheetUnit || catalog?.unit || 'kg');

    const dupKey = `${member.id}|${norm(product)}`;
    if (seen.has(dupKey)) { fail(`Repete o cooperado e o produto da linha ${seen.get(dupKey)}.`); continue; }
    seen.set(dupKey, line);

    const data: PlanCell[] = [];
    const bad: string[] = [];
    months.forEach((v, i) => {
      if (v === null) return;
      const quantity = parseNumberBR(v);
      if (quantity === null || quantity < 0) { bad.push(`${MONTHS[i]}: "${v}"`); return; }
      const before = existing[0]?.months[i] ?? 0;
      if (Math.abs(before - quantity) < 1e-9) return;
      data.push({ member_id: member.id, product_type: productType, month: i + 1, unit, quantity });
      row.changes.push({ label: MONTHS[i], from: existing[0] ? fmt(before) : '', to: `${fmt(quantity)} ${unit}` });
    });
    if (bad.length) { row.changes = []; fail(`Quantidade inválida em ${bad.join(', ')}.`); continue; }
    if (!catalog && !existing[0]) row.notes.push('Produto fora do catálogo. Confira se o nome está certo.');
    if (member.status && member.status !== 'active') row.notes.push('Cooperado inativo.');
    row.title = `${member.name} · ${productType}`;
    row.kind = !data.length ? 'same' : existing[0] ? 'update' : 'new';
    row.data = data;
  }
  return out;
}
