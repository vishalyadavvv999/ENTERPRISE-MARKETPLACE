import readXlsxFile from 'read-excel-file/browser';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { sanitizeSpreadsheetCell } from './adminReportUtils';
import {
  LEGACY_XLS_ERROR_MESSAGE,
  MAX_SPREADSHEET_BYTES,
  matrixToSafeObjects,
  parseCsvToMatrix,
  sanitizeSheetName,
} from './csvUtils';

export interface WorkbookSheetInput {
  name: string;
  columns?: readonly string[];
  rows: ReadonlyArray<Record<string, unknown>>;
}

export function buildSanitizedSheetRows(
  columns: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>
): Row[] {
  const resolvedColumns =
    columns.length > 0 ? [...columns] : rows.length > 0 ? Object.keys(rows[0]) : ['Data'];

  const headerRow: Row = resolvedColumns.map((col) => ({
    value: String(sanitizeSpreadsheetCell(col)),
    type: String,
    fontWeight: 'bold',
  }));

  const dataRows: Row[] = rows.map((row) =>
    resolvedColumns.map((col) => {
      const cleaned = sanitizeSpreadsheetCell(row[col]);
      if (typeof cleaned === 'number') {
        return { value: cleaned, type: Number };
      }
      return { value: cleaned, type: String };
    })
  );

  return [headerRow, ...dataRows];
}

export async function downloadWorkbookXlsx(
  sheets: ReadonlyArray<WorkbookSheetInput>,
  filename: string
): Promise<void> {
  const usedNames = new Set<string>();
  const formatted = sheets.map((s, idx) => ({
    sheet: sanitizeSheetName(s.name, usedNames, idx + 1),
    data: buildSanitizedSheetRows(s.columns ?? [], s.rows),
  }));

  const safeFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  await writeXlsxFile(formatted, { worker: false }).toFile(safeFilename);
}

export async function readSpreadsheetFileToObjects(
  file: File
): Promise<{ sheetName: string; rows: Record<string, unknown>[] }> {
  if (file.size === 0) {
    throw new Error('Selected spreadsheet file is empty.');
  }
  if (file.size > MAX_SPREADSHEET_BYTES) {
    throw new Error('Spreadsheet file exceeds the 5 MB upload limit.');
  }

  const lowerName = file.name.trim().toLowerCase();
  if (lowerName.endsWith('.xls')) {
    throw new Error(LEGACY_XLS_ERROR_MESSAGE);
  }

  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const matrix = parseCsvToMatrix(text);
    return { sheetName: 'CSV', rows: matrixToSafeObjects(matrix) };
  }

  if (!lowerName.endsWith('.xlsx')) {
    throw new Error('Unsupported file format. Please upload an .xlsx or .csv file.');
  }

  const sheets = await readXlsxFile(file, { worker: false });
  const first = sheets[0];
  if (!first) {
    throw new Error('Uploaded spreadsheet has no sheets.');
  }
  return {
    sheetName: first.sheet || 'Sheet1',
    rows: matrixToSafeObjects(first.data as unknown[][]),
  };
}
