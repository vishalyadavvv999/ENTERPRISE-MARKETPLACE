import { AuctionLot, TransactionRecord } from '../types';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatMoney(amount: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  if (code === 'INR') return formatINR(amount);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${code} ${new Intl.NumberFormat('en-US').format(amount)}`;
  }
}

export function formatNumberIN(num: number): string {
  return new Intl.NumberFormat('en-IN').format(num);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateAuctionCatalogueText(lot: AuctionLot): string {
  const specs = lot.specifications.map((s) => `  - ${s.label}: ${s.value}`).join('\n');
  const terms = lot.terms.map((t, idx) => `  ${idx + 1}. ${t}`).join('\n');

  return `====================================================================
GLOBAL E-AUCTION — OFFICIAL SAMPLE LOT CATALOGUE
Reference Portal: https://www.globaleauctions.in
Notice: Sample demonstration catalogue generated for evaluation.
====================================================================

AUCTION ID      : ${lot.auctionCode}
LOT TITLE       : ${lot.title}
CATEGORY        : ${lot.categoryName}
SELLER          : ${lot.sellerName}
LOCATION        : ${lot.location}
QUANTITY        : ${lot.quantity} ${lot.unit}
HSN CODE        : ${lot.hsnCode}

FINANCIAL & STATUTORY TERMS
--------------------------------------------------------------------
Starting Reserve Price : ${formatINR(lot.startingPrice)}
Current Highest Bid    : ${formatINR(lot.currentBid)}
Minimum Bid Increment  : ${formatINR(lot.minIncrement)}
Pre-Bid EMD Required   : ${formatINR(lot.preBidEmd)}
Applicable GST         : ${lot.gstPercent}%
Applicable TCS         : ${lot.tcsPercent}%

AUCTION SCHEDULE & INSPECTION
--------------------------------------------------------------------
Bidding Opens          : ${formatDateTime(lot.startDate)}
Bidding Closes         : ${formatDateTime(lot.closingDate)}
Inspection Schedule    : ${lot.inspectionDetails}

MATERIAL & ASSET DESCRIPTION
--------------------------------------------------------------------
${lot.description}

TECHNICAL SPECIFICATIONS
--------------------------------------------------------------------
${specs}

STANDARD TERMS & CONDITIONS
--------------------------------------------------------------------
${terms}
====================================================================
`;
}

export function generateInvoiceText(tx: TransactionRecord): string {
  return `====================================================================
GLOBAL E-AUCTION — DEMO PROFORMA TAX INVOICE
Portal: https://www.globaleauctions.in
Note: Sample demonstration invoice (non-fiscal).
====================================================================

Invoice No   : ${tx.invoiceNo}
Date         : ${formatDateShort(tx.date)}
Buyer        : ${tx.companyName}
Auction Code : ${tx.auctionCode}
Asset / Lot  : ${tx.assetTitle}
Status       : ${tx.status}

BREAKDOWN
--------------------------------------------------------------------
Hammer / Base Value  : ${formatINR(tx.baseAmount)}
GST Applied          : ${formatINR(tx.gstAmount)}
TCS Applied          : ${formatINR(tx.tcsAmount)}
--------------------------------------------------------------------
Total Payable Value  : ${formatINR(tx.totalAmount)}
====================================================================
`;
}

export function exportSalesReportCSV(lots: AuctionLot[]): string {
  const header = ['AuctionCode', 'Title', 'Category', 'Seller', 'Location', 'Quantity', 'Unit', 'StartingPrice', 'CurrentBid', 'TotalBids', 'Status'];
  const rows = lots.map((l) => [
    l.auctionCode,
    `"${l.title.replace(/"/g, '""')}"`,
    `"${l.categoryName}"`,
    `"${l.sellerName}"`,
    `"${l.location}"`,
    l.quantity,
    l.unit,
    l.startingPrice,
    l.currentBid,
    l.totalBids,
    l.status,
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
