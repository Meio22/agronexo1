
import * as XLSX from 'xlsx';

export interface ExportColumn {
  header: string;
  dataKey: string;
  width?: number;
  type?: 'date' | 'currency' | 'boolean' | 'text' | 'number';
  format?: string;
}

export interface ExportOptions {
  title: string;
  filename: string;
  columns: ExportColumn[];
  data: any[];
}

const DATE_SUFFIXES = ['_date', '_deadline', '_until', '_at'];

const inferType = (col: ExportColumn): ExportColumn['type'] => {
  if (col.type) return col.type;
  const key = col.dataKey.toLowerCase();
  if (DATE_SUFFIXES.some((s) => key.endsWith(s))) return 'date';
  return undefined;
};

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  // For ISO date strings (YYYY-MM-DD), parse as local to avoid TZ shift
  if (typeof value === 'string') {
    const isoDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (isoDateOnly) {
      const [y, m, d] = value.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
};

export const exportToXLSX = (options: ExportOptions) => {
  const { title, filename, columns, data } = options;

  // Resolve effective types (with auto-detection)
  const colTypes = columns.map((c) => ({ ...c, type: inferType(c) }));

  // Build matrix rows preserving native types (Date for dates)
  const dataRows = data.map((item) =>
    colTypes.map((col) => {
      let value = col.dataKey.split('.').reduce((obj: any, key: string) => {
        return obj && obj[key] !== undefined ? obj[key] : null;
      }, item);

      if (value === null || value === undefined) {
        return col.type === 'date' ? null : '-';
      }

      if (col.type === 'date') {
        return toDate(value);
      }

      if (typeof value === 'boolean') {
        return value ? 'Sim' : 'Não';
      }

      if (typeof value === 'number' && col.dataKey.includes('value')) {
        return new Intl.NumberFormat('pt-BR', {
          style: 'currency',
          currency: 'BRL',
        }).format(value);
      }

      if (col.dataKey === 'status') {
        switch (value) {
          case 'active': return 'Ativo';
          case 'inactive': return 'Inativo';
          case 'pending': return 'Pendente';
          default: return value || '-';
        }
      }
      if (col.dataKey === 'marital_status') {
        switch (value) {
          case 'single': return 'Solteiro(a)';
          case 'married': return 'Casado(a)';
          case 'divorced': return 'Divorciado(a)';
          case 'widowed': return 'Viúvo(a)';
          default: return value || '-';
        }
      }
      if (col.dataKey === 'member_type') {
        switch (value) {
          case 'regular': return 'Regular';
          case 'cooperated': return 'Cooperado';
          case 'leader': return 'Liderança';
          default: return value || '-';
        }
      }
      if (col.dataKey === 'account_type') {
        switch (value) {
          case 'checking': return 'Conta Corrente';
          case 'savings': return 'Poupança';
          default: return value || '-';
        }
      }
      if (col.dataKey === 'pix_key_type') {
        switch (value) {
          case 'cpf': return 'CPF';
          case 'cnpj': return 'CNPJ';
          case 'email': return 'E-mail';
          case 'phone': return 'Telefone';
          case 'random': return 'Chave Aleatória';
          default: return value || '-';
        }
      }

      return value;
    })
  );

  const currentDate = new Date().toLocaleDateString('pt-BR');
  const headers = columns.map((c) => c.header);

  const finalData: any[][] = [
    [title],
    [`Gerado em: ${currentDate}`],
    [],
    headers,
    ...dataRows,
  ];

  const ws = XLSX.utils.aoa_to_sheet(finalData, { cellDates: true });

  // Apply date formatting to cells in date columns
  const dateFormat = 'dd/mm/yyyy';
  const headerRowIndex = 3; // 0-based: row 4
  const firstDataRow = headerRowIndex + 1; // row 5 (0-based: 4)

  colTypes.forEach((col, colIdx) => {
    if (col.type !== 'date') return;
    const fmt = col.format || dateFormat;
    for (let r = 0; r < dataRows.length; r++) {
      const cellRef = XLSX.utils.encode_cell({ r: firstDataRow + r, c: colIdx });
      const cell = ws[cellRef];
      if (cell && cell.v instanceof Date) {
        cell.t = 'd';
        cell.z = fmt;
      }
    }
  });

  // Column widths
  ws['!cols'] = columns.map((col) => ({ wch: col.width || 15 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dados');

  XLSX.writeFile(wb, `${filename}.xlsx`);
};

export interface SheetSpec {
  name: string;
  title?: string;
  columns: ExportColumn[];
  rows: any[][];
}

/**
 * Exporta múltiplas abas em um único arquivo .xlsx.
 * As linhas já vêm formatadas pelo chamador (matriz de valores).
 */
export const exportMultiSheetXLSX = (filename: string, sheets: SheetSpec[]) => {
  const wb = XLSX.utils.book_new();
  const currentDate = new Date().toLocaleDateString('pt-BR');

  sheets.forEach((sheet) => {
    const headers = sheet.columns.map((c) => c.header);
    const aoa: any[][] = [
      [sheet.title || sheet.name],
      [`Gerado em: ${currentDate}`],
      [],
      headers,
      ...sheet.rows,
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
    ws['!cols'] = sheet.columns.map((col) => ({ wch: col.width || 18 }));

    const firstDataRow = 4;
    sheet.columns.forEach((col, colIdx) => {
      if (col.type !== 'date' && col.type !== 'currency') return;
      for (let r = 0; r < sheet.rows.length; r++) {
        const cellRef = XLSX.utils.encode_cell({ r: firstDataRow + r, c: colIdx });
        const cell = ws[cellRef];
        if (!cell) continue;
        if (col.type === 'date' && cell.v instanceof Date) {
          cell.t = 'd';
          cell.z = col.format || 'dd/mm/yyyy';
        } else if (col.type === 'currency' && typeof cell.v === 'number') {
          cell.t = 'n';
          cell.z = col.format || 'R$ #,##0.00';
        }
      }
    });

    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  });

  XLSX.writeFile(wb, `${filename}.xlsx`);
};
