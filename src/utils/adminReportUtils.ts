import { isExportListing } from './tradeUtils';

export type ReportRange = '7d' | '30d' | '90d' | 'all';

export const REPORT_RANGE_LABELS: Record<ReportRange, string> = {
  all: 'All Time',
  '7d': 'Last 7 Days',
  '30d': 'Last 30 Days',
  '90d': 'Last 90 Days',
};

export interface DailyTrendPoint {
  date: string;
  label: string;
  count: number;
}

export function getRangeCutoffMs(range: ReportRange, nowMs = Date.now()): number | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return nowMs - days * 86_400_000;
}

export function filterByDateRange<T>(
  items: readonly T[],
  getDate: (item: T) => string | undefined | null,
  range: ReportRange,
  nowMs = Date.now()
): T[] {
  const cutoff = getRangeCutoffMs(range, nowMs);
  if (cutoff === null) return [...items];
  return items.filter((item) => {
    const raw = getDate(item);
    if (!raw) return false;
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return false;
    return ms >= cutoff && ms <= nowMs + 60_000;
  });
}

export function buildDailyTrend(
  dates: ReadonlyArray<string | undefined | null>,
  days: number,
  nowMs = Date.now()
): DailyTrendPoint[] {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  const normalizedDates = dates.filter((d): d is string => typeof d === 'string' && d.length >= 10);
  const countsByIso = new Map<string, number>();
  for (const dt of normalizedDates) {
    const parsed = Date.parse(dt);
    const iso = Number.isFinite(parsed)
      ? new Date(parsed).toISOString().slice(0, 10)
      : dt.slice(0, 10);
    countsByIso.set(iso, (countsByIso.get(iso) || 0) + 1);
  }

  const result: DailyTrendPoint[] = [];
  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    });
    result.push({
      date: iso,
      label,
      count: countsByIso.get(iso) || 0,
    });
  }
  return result;
}

export interface ReportUserLike {
  id: string;
  role?: string;
  status?: string;
  verificationStatus?: string;
  isExporter?: boolean;
  joinedDate?: string;
}

export interface ReportSessionLike {
  userId?: string;
  status?: string;
  loginAt?: string;
  createdAt?: string;
  lastActiveAt?: string;
}

export interface ReportListingLike {
  status?: string;
  moderationStatus?: string;
  isDeleted?: boolean;
  country?: string;
  currency?: string;
  tradeTerms?: string;
  createdAt?: string;
}

export interface ReportInquiryLike {
  createdAt?: string;
}

export interface ReportRequirementLike {
  status?: string;
  createdAt?: string;
}

export interface ReportQuotationLike {
  createdAt?: string;
}

export interface ReportActivityLike {
  action?: string;
  activityType?: string;
  createdAt?: string;
}

export interface AdminReportSummaryInput {
  users: readonly ReportUserLike[];
  sessions: readonly ReportSessionLike[];
  listings: readonly ReportListingLike[];
  productInquiries: readonly ReportInquiryLike[];
  requirements: readonly ReportRequirementLike[];
  quotations: readonly ReportQuotationLike[];
  businessInquiries: readonly ReportInquiryLike[];
  auctionLeads: readonly ReportInquiryLike[];
  activityLogs?: readonly ReportActivityLike[];
  range?: ReportRange;
  nowMs?: number;
}

export interface AdminReportSummary {
  range: ReportRange;
  registrations: {
    total: number;
    buyers: number;
    sellers: number;
    both: number;
    verified: number;
    pending: number;
    suspended: number;
    exporters: number;
  };
  loginActivity: {
    totalSessions: number;
    activeSessions: number;
    loggedOutSessions: number;
    expiredSessions: number;
    uniqueUsers: number;
    authLogEvents: number;
  };
  products: {
    total: number;
    approvedActive: number;
    pending: number;
    rejected: number;
    draft: number;
    exportReady: number;
  };
  enquiries: {
    productInquiries: number;
    requirements: number;
    openRequirements: number;
    quotations: number;
    total: number;
  };
  businessLeads: {
    businessInquiries: number;
    auctionLeads: number;
    total: number;
  };
}

export function summarizeAdminReports(input: AdminReportSummaryInput): AdminReportSummary {
  const range = input.range ?? 'all';
  const nowMs = input.nowMs ?? Date.now();

  const users = filterByDateRange(input.users, (u) => u.joinedDate, range, nowMs);
  const sessions = filterByDateRange(
    input.sessions,
    (s) => s.loginAt || s.createdAt || s.lastActiveAt,
    range,
    nowMs
  );
  const listings = filterByDateRange(
    input.listings.filter((l) => !l.isDeleted),
    (l) => l.createdAt,
    range,
    nowMs
  );
  const productInquiries = filterByDateRange(
    input.productInquiries,
    (i) => i.createdAt,
    range,
    nowMs
  );
  const requirements = filterByDateRange(input.requirements, (r) => r.createdAt, range, nowMs);
  const quotations = filterByDateRange(input.quotations, (q) => q.createdAt, range, nowMs);
  const businessInquiries = filterByDateRange(
    input.businessInquiries,
    (b) => b.createdAt,
    range,
    nowMs
  );
  const auctionLeads = filterByDateRange(input.auctionLeads, (a) => a.createdAt, range, nowMs);
  const logs = filterByDateRange(input.activityLogs || [], (l) => l.createdAt, range, nowMs);

  const uniqueSessionUsers = new Set(
    sessions.map((s) => s.userId).filter((uid): uid is string => Boolean(uid))
  );

  const authLogEvents = logs.filter((l) => {
    const token = String(l.activityType || l.action || '').toLowerCase();
    return token.includes('login') || token.includes('logout') || token.includes('sign_in') || token.includes('auth');
  }).length;

  return {
    range,
    registrations: {
      total: users.length,
      buyers: users.filter((u) => u.role === 'buyer').length,
      sellers: users.filter((u) => u.role === 'seller').length,
      both: users.filter((u) => u.role === 'both').length,
      verified: users.filter(
        (u) => u.status === 'verified' || u.verificationStatus === 'approved'
      ).length,
      pending: users.filter((u) => u.status === 'pending').length,
      suspended: users.filter((u) => u.status === 'suspended').length,
      exporters: users.filter((u) => Boolean(u.isExporter)).length,
    },
    loginActivity: {
      totalSessions: sessions.length,
      activeSessions: sessions.filter((s) => s.status === 'active').length,
      loggedOutSessions: sessions.filter((s) => s.status === 'logged_out').length,
      expiredSessions: sessions.filter((s) => s.status === 'expired' || s.status === 'revoked')
        .length,
      uniqueUsers: uniqueSessionUsers.size,
      authLogEvents,
    },
    products: {
      total: listings.length,
      approvedActive: listings.filter(
        (l) => l.status === 'active' && (l.moderationStatus || 'approved') === 'approved'
      ).length,
      pending: listings.filter((l) => l.moderationStatus === 'pending').length,
      rejected: listings.filter((l) => l.moderationStatus === 'rejected').length,
      draft: listings.filter((l) => l.status === 'draft').length,
      exportReady: listings.filter((l) => isExportListing(l)).length,
    },
    enquiries: {
      productInquiries: productInquiries.length,
      requirements: requirements.length,
      openRequirements: requirements.filter((r) => r.status === 'open').length,
      quotations: quotations.length,
      total: productInquiries.length + requirements.length + quotations.length,
    },
    businessLeads: {
      businessInquiries: businessInquiries.length,
      auctionLeads: auctionLeads.length,
      total: businessInquiries.length + auctionLeads.length,
    },
  };
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  const str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function sanitizeRowForExport<T extends Record<string, unknown>>(
  row: T
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, val] of Object.entries(row)) {
    out[key] = sanitizeSpreadsheetCell(val);
  }
  return out;
}

function escapeCsvField(cell: string | number): string {
  const str = String(cell);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns?: readonly string[]
): string {
  const headers =
    columns && columns.length > 0
      ? [...columns]
      : rows.length > 0
      ? Object.keys(rows[0])
      : [];

  if (headers.length === 0) return '\uFEFF';

  const lines: string[] = [headers.map((h) => escapeCsvField(sanitizeSpreadsheetCell(h))).join(',')];
  for (const row of rows) {
    const line = headers
      .map((col) => escapeCsvField(sanitizeSpreadsheetCell(row[col])))
      .join(',');
    lines.push(line);
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/csv;charset=utf-8;'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
