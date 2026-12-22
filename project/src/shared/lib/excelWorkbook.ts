import type { CellValue, Worksheet, Workbook } from 'exceljs';

export type SheetCellValue = string | number | boolean | Date | null;

function unwrapCellValue(value: CellValue, raw: boolean): SheetCellValue {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return raw ? value : value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return raw ? value : String(value);
  }
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
    if ('result' in value) {
      return unwrapCellValue((value.result ?? '') as CellValue, raw);
    }
    if ('text' in value && value.text !== undefined) {
      return raw ? value.text : String(value.text);
    }
    if ('error' in value) {
      return '';
    }
  }
  return String(value);
}

export async function loadExcelWorkbook(buffer: ArrayBuffer): Promise<Workbook> {
  const ExcelJSModule = await import('exceljs');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ExcelJS = (ExcelJSModule as any).default || ExcelJSModule;
  const workbook: Workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

export function worksheetToGrid(
  worksheet: Worksheet | undefined,
  options: { raw?: boolean } = {}
): SheetCellValue[][] {
  if (!worksheet) return [];
  const raw = options.raw ?? true;
  const rows: SheetCellValue[][] = [];

  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    const converted = values.map((cell) => unwrapCellValue(cell as CellValue, raw));
    rows.push(converted);
  });

  return rows;
}

export function worksheetToObjects(
  worksheet: Worksheet | undefined,
  options: { raw?: boolean } = {}
): Record<string, unknown>[] {
  const grid = worksheetToGrid(worksheet, options);
  if (grid.length === 0) return [];

  const headers = grid[0].map((cell) => String(cell ?? '').trim());
  return grid.slice(1).map((row) => {
    const record: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      if (header) {
        record[header] = row[index] ?? '';
      }
    });
    return record;
  });
}
