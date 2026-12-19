/**
 * Runtime-agnostic spreadsheet helpers (CSV parsing/serialization, safe object mapping,
 * and Excel sheet-name normalization). Safe to import in both browser and Node.js.
 */

export const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_SPREADSHEET_ROWS = 5_000;
export const MAX_SPREADSHEET_COLS = 100;

export const LEGACY_XLS_ERROR_MESSAGE =
  'Legacy binary .xls files are disabled for security. Please save or export your file as .xlsx or .csv and upload again.';

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const INVALID_SHEET_CHARS_RE = /[:\\/?*[\]]/g;

/**
 * Single-pass RFC-4180 CSV parser without backtracking regular expressions.
 * Strips an optional UTF-8 BOM and enforces row/column limits.
 */
export function parseCsvToMatrix(
  rawText: string,
  options?: { maxRows?: number; maxCols?: number }
): string[][] {
  const maxRows = options?.maxRows ?? MAX_SPREADSHEET_ROWS;
  const maxCols = options?.maxCols ?? MAX_SPREADSHEET_COLS;
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    if (row.length < maxCols) {
      row.push(field);
    }
    field = '';
  };

  const pushRow = () => {
    if (rows.length >= maxRows) return;
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      pushField();
    } else if (ch === '\r') {
      pushRow();
      if (i + 1 < text.length && text[i + 1] === '\n') {
        i++;
      }
      if (rows.length >= maxRows) break;
    } else if (ch === '\n') {
      pushRow();
      if (rows.length >= maxRows) break;
    } else {
      field += ch;
    }
  }

  if (rows.length < maxRows && (field.length > 0 || row.length > 0)) {
    pushRow();
  }

  return rows;
}

function formatMatrixCellForCsv(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  return String(value);
}

/**
 * Converts a 2D spreadsheet matrix to plain CSV text, omitting completely blank rows.
 */
export function matrixToCsv(matrix: ReadonlyArray<ReadonlyArray<unknown>>): string {
  const lines: string[] = [];
  for (const row of matrix) {
    if (!Array.isArray(row)) continue;
    const formatted = row.map(formatMatrixCellForCsv);
    const hasValue = formatted.some((cell) => cell.trim().length > 0);
    if (!hasValue) continue;
    const escaped = formatted.map((cell) =>
      /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
    );
    lines.push(escaped.join(','));
  }
  return lines.join('\n');
}

/**
 * Converts a 2D matrix (row 0 = headers) into plain row objects while stripping
 * prototype-pollution keys (`__proto__`, `constructor`, `prototype`) and blank rows.
 */
export function matrixToSafeObjects(
  matrix: ReadonlyArray<ReadonlyArray<unknown>>,
  maxRows = MAX_SPREADSHEET_ROWS
): Record<string, unknown>[] {
  if (!Array.isArray(matrix) || matrix.length < 2) return [];
  const headerRow = matrix[0] || [];
  const headers = headerRow.slice(0, MAX_SPREADSHEET_COLS).map((cell: unknown) => {
    const key = String(cell ?? '').trim();
    if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) return '';
    return key;
  });

  const out: Record<string, unknown>[] = [];
  const limit = Math.min(matrix.length, maxRows + 1);
  for (let r = 1; r < limit; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;
    const obj: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    let hasContent = false;
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      const val = c < rawRow.length ? rawRow[c] : '';
      const normalized = val === null || val === undefined ? '' : val;
      if (String(normalized).trim().length > 0) {
        hasContent = true;
      }
      obj[header] = normalized;
    }
    if (hasContent) {
      out.push({ ...obj });
    }
  }
  return out;
}

/**
 * Sanitizes and deduplicates an Excel worksheet name to satisfy Excel's 31-character
 * limit and disallowed character restrictions (`: \ / ? * [ ]`).
 */
export function sanitizeSheetName(raw: string, used: Set<string>, fallbackIndex: number): string {
  const cleaned = String(raw || '')
    .replace(INVALID_SHEET_CHARS_RE, ' ')
    .replace(/^'+|'+$/g, '')
    .trim();
  const base = (cleaned || `Sheet ${fallbackIndex}`).slice(0, 31).trim() || `Sheet ${fallbackIndex}`;
  if (!used.has(base.toLowerCase())) {
    used.add(base.toLowerCase());
    return base;
  }
  for (let n = 2; n < 1000; n++) {
    const suffix = ` ${n}`;
    const candidate = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = `Sheet ${fallbackIndex}_${Date.now().toString(36)}`.slice(0, 31);
  used.add(fallback.toLowerCase());
  return fallback;
}
