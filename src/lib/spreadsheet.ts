// Leitura de planilhas para importação e criação dos modelos.
import * as XLSX from 'xlsx';
import { normalizeProductName as norm } from '@/utils/productKey';

export type Cell = string | number | null;
export interface SheetColumn { key: string; label: string; aliases?: string[] }
export interface SheetRow { line: number; cells: Record<string, Cell> }
export interface SheetData { rows: SheetRow[]; ignored: string[]; found: Set<string> }

const MAX_BYTES = 10 * 1024 * 1024;

function openBook(bytes: Uint8Array, name: string): XLSX.WorkBook {
  if (!/\.csv$/i.test(name)) return XLSX.read(bytes, { type: 'array' });
  // CSV do Excel brasileiro costuma vir em Windows-1252; raw evita ler "1,5" e 03/04 no padrão americano
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  return XLSX.read(text, { type: 'string', raw: true });
}

/** Lê a primeira aba. O cabeçalho pode estar abaixo de um título, como nos arquivos exportados pelo sistema. */
export function readSheet(bytes: Uint8Array, name: string, columns: SheetColumn[]): SheetData {
  if (bytes.length > MAX_BYTES) throw new Error('O arquivo passa de 10 MB.');
  let ws: XLSX.WorkSheet;
  try {
    const book = openBook(bytes, name);
    ws = book.Sheets[book.SheetNames[0]];
  } catch { throw new Error('Não consegui abrir o arquivo. Use uma planilha .xlsx, .xls ou .csv.'); }
  if (!ws?.['!ref']) throw new Error('A primeira aba da planilha está vazia.');
  const first = XLSX.utils.decode_range(ws['!ref']).s.r + 1;
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });

  const byName = new Map<string, string>();
  for (const c of columns) for (const n of [c.label, ...(c.aliases ?? [])]) byName.set(norm(n), c.key);
  const keyOf = (v: unknown) => byName.get(norm(String(v ?? '').replace(/\*/g, '')));

  let header = -1, best = 1;
  grid.slice(0, 15).forEach((r, i) => {
    const hits = new Set(r.map(keyOf).filter(Boolean)).size;
    if (hits > best) { best = hits; header = i; }
  });
  if (header < 0) throw new Error('Não encontrei os títulos das colunas. Baixe o modelo e use os mesmos títulos.');

  const found = new Set<string>();
  const ignored: string[] = [];
  const keys = grid[header].map((v) => {
    const key = keyOf(v);
    if (key && !found.has(key)) { found.add(key); return key; }
    if (String(v ?? '').trim()) ignored.push(String(v).trim());
    return null;
  });
  const rows = grid.slice(header + 1).map((r, i) => {
    const cells: Record<string, Cell> = {};
    keys.forEach((k, c) => {
      if (!k) return;
      const v = r[c];
      const t = typeof v === 'string' ? v.trim() : v;
      cells[k] = t === undefined || t === '' || t === '-' || t === '—' ? null : typeof t === 'number' ? t : t === null ? null : String(t);
    });
    return { line: first + header + 1 + i, cells };
  }).filter((r) => Object.values(r.cells).some((v) => v !== null));
  return { rows, ignored, found };
}

/** "1.234,5" → 1234.5; "1.234" → 1234; "1.5" → 1.5. Devolve null quando não é número. */
export function parseNumberBR(v: Cell | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = (v ?? '').replace(/\s/g, '');
  if (s.includes(',')) {
    if (!/^-?(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Data do Excel, dd/mm/aaaa ou aaaa-mm-dd → aaaa-mm-dd. Devolve null quando a data não existe. */
export function parseDateBR(v: Cell | undefined): string | null {
  let y: number, m: number, d: number;
  if (typeof v === 'number') {
    // Pequena folga: datas gravadas pelo sistema podem ficar segundos antes da meia-noite
    const p = XLSX.SSF.parse_date_code(Math.floor(v + 0.01));
    if (!p) return null;
    ({ y, m, d } = p);
  } else {
    const s = (v ?? '').trim();
    const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (br) [d, m, y] = br.slice(1).map(Number);
    else if (iso) [y, m, d] = iso.slice(1).map(Number);
    else return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || y > 2200 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function downloadSheet(filename: string, rows: Cell[][]) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map((h) => ({ wch: Math.max(10, String(h ?? '').length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dados');
  XLSX.writeFile(wb, filename);
}

export interface ReviewRow<T> {
  line: number;
  title: string;
  kind: 'new' | 'update' | 'same' | 'error';
  changes: { label: string; from: string; to: string }[];
  /** Motivo do erro ou pontos de atenção. */
  notes: string[];
  data: T | null;
}
