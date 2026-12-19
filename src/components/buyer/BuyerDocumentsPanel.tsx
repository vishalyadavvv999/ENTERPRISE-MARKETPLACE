import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Gavel,
  Search,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import {
  AuctionLot,
  RevenueTransaction,
  TransactionRecord,
  VerificationRequest,
} from '../../types';
import { enterpriseService } from '../../services/enterpriseService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import {
  downloadTextFile,
  formatDateShort,
  formatDateTime,
  formatINR,
  generateInvoiceText,
} from '../../utils/formatters';

interface BuyerDocumentsPanelProps {
  myInvoices: RevenueTransaction[];
  buyerTransactions: TransactionRecord[];
  relevantAuctions: AuctionLot[];
  onOpenKycUpload: () => void;
  onPayInvoice: (inv: RevenueTransaction) => void;
}

type DocFilter = 'all' | 'kyc' | 'invoices' | 'catalogues';

export const BuyerDocumentsPanel: React.FC<BuyerDocumentsPanelProps> = ({
  myInvoices,
  buyerTransactions,
  relevantAuctions,
  onOpenKycUpload,
  onPayInvoice,
}) => {
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<string>('unverified');
  const [loadingKyc, setLoadingKyc] = useState(true);
  const [filter, setFilter] = useState<DocFilter>('all');
  const [search, setSearch] = useState('');
  const [docError, setDocError] = useState('');

  useEffect(() => {
    let active = true;
    enterpriseService
      .getMyVerification()
      .then((res) => {
        if (!active) return;
        setVerificationStatus(res.verificationStatus);
        setVerifications(res.requests);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingKyc(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kycDocs = useMemo(() => {
    const docs: {
      id: string;
      label: string;
      url: string;
      companyName: string;
      gstin: string;
      status: string;
      submittedAt: string;
    }[] = [];
    for (const req of verifications) {
      for (let i = 0; i < (req.documentUrls || []).length; i++) {
        const d = req.documentUrls[i];
        docs.push({
          id: `${req.id}-doc-${i}`,
          label: d.label,
          url: d.url,
          companyName: req.companyName,
          gstin: req.gstin,
          status: req.status,
          submittedAt: req.submittedAt,
        });
      }
    }
    return docs;
  }, [verifications]);

  const auctionDocs = useMemo(() => {
    const items: {
      id: string;
      title: string;
      auctionCode: string;
      auctionTitle: string;
      url: string;
      kind: 'Catalogue' | 'Supporting Doc';
      external: boolean;
    }[] = [];
    const seen = new Set<string>();
    for (const lot of relevantAuctions) {
      if (lot.catalogueFileUrl && !seen.has(`${lot.id}-cat`)) {
        seen.add(`${lot.id}-cat`);
        items.push({
          id: `${lot.id}-cat`,
          title: lot.catalogueFileName || `${lot.auctionCode} Official Catalogue`,
          auctionCode: lot.auctionCode,
          auctionTitle: lot.title,
          url: lot.catalogueFileUrl,
          kind: 'Catalogue',
          external: false,
        });
      }
      for (const sd of lot.supportingDocuments || []) {
        if (!seen.has(sd.id)) {
          seen.add(sd.id);
          items.push({
            id: sd.id,
            title: sd.name,
            auctionCode: lot.auctionCode,
            auctionTitle: lot.title,
            url: sd.url,
            kind: 'Supporting Doc',
            external: true,
          });
        }
      }
    }
    return items;
  }, [relevantAuctions]);

  const q = search.trim().toLowerCase();

  const filteredKyc = kycDocs.filter(
    (d) =>
      !q ||
      d.label.toLowerCase().includes(q) ||
      d.gstin.toLowerCase().includes(q) ||
      d.companyName.toLowerCase().includes(q)
  );
  const filteredInvoices = myInvoices.filter(
    (inv) =>
      !q ||
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.description.toLowerCase().includes(q) ||
      inv.referenceCode.toLowerCase().includes(q)
  );
  const filteredAuctionTx = buyerTransactions.filter(
    (tx) =>
      !q ||
      tx.invoiceNo.toLowerCase().includes(q) ||
      tx.assetTitle.toLowerCase().includes(q) ||
      tx.auctionCode.toLowerCase().includes(q)
  );
  const filteredAuctionDocs = auctionDocs.filter(
    (d) =>
      !q ||
      d.title.toLowerCase().includes(q) ||
      d.auctionCode.toLowerCase().includes(q) ||
      d.auctionTitle.toLowerCase().includes(q)
  );

  const totalCount =
    kycDocs.length + myInvoices.length + buyerTransactions.length + auctionDocs.length;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F233C]">
              Buyer Document Management Center ({totalCount})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Centralized repository for uploaded Business KYC &amp; GST/PAN certificates, commercial tax invoices, and official e-auction catalogues.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenKycUpload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] whitespace-nowrap"
          >
            <UploadCloud className="h-4 w-4" />
            <span>Upload / Manage KYC Docs</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All (${totalCount})` },
                { id: 'kyc', label: `KYC & Compliance (${kycDocs.length})` },
                {
                  id: 'invoices',
                  label: `Tax Invoices (${myInvoices.length + buyerTransactions.length})`,
                },
                { id: 'catalogues', label: `Auction Catalogues (${auctionDocs.length})` },
              ] as { id: DocFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'border-[#0F233C] bg-[#0F233C] text-white'
                    : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B] hover:text-[#0F233C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents or codes..."
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {docError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {docError}
        </div>
      )}

      {/* 1. KYC & Compliance Documents */}
      {(filter === 'all' || filter === 'kyc') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#1E4FD6]" />
              <h3 className="font-display text-base font-bold text-[#0F233C]">
                Business KYC &amp; Compliance Vault
              </h3>
            </div>
            <span className="rounded-md border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#0F233C]">
              KYC Status: {verificationStatus}
            </span>
          </div>

          {loadingKyc ? (
            <p className="py-6 text-center text-xs text-[#64748B]">Loading KYC documents...</p>
          ) : filteredKyc.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-xs text-[#64748B]">
                No KYC compliance documents uploaded yet. Upload GST Certificate, PAN Card, or Trade License for verification.
              </p>
              <button
                type="button"
                onClick={onOpenKycUpload}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
              >
                <UploadCloud className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>Upload First KYC Document</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredKyc.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F233C]">{doc.label}</p>
                    <p className="mt-0.5 text-[#64748B] tabular-nums">
                      {doc.companyName} · GSTIN <span className="font-mono">{doc.gstin}</span> ·
                      Uploaded {formatDateTime(doc.submittedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        doc.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : doc.status === 'rejected'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {doc.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDocError('');
                        void openOrDownloadMedia(doc.url, doc.label).catch((err) => {
                          setDocError(
                            (err as { message?: string }).message ||
                              'Unable to open document from cloud storage.'
                          );
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#1E4FD6] hover:border-[#1E4FD6]"
                    >
                      <span>Open File</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Commercial & Auction Tax Invoices */}
      {(filter === 'all' || filter === 'invoices') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <FileCheck2 className="h-4 w-4 text-[#1E4FD6]" />
            <h3 className="font-display text-base font-bold text-[#0F233C]">
              Commercial GST Invoices &amp; Auction Proforma Receipts
            </h3>
          </div>

          {filteredInvoices.length === 0 && filteredAuctionTx.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              No GST invoices or proforma tax receipts issued on your account yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#1E4FD6]">{inv.invoiceNo}</span>
                      <span className="font-semibold text-[#0F233C]">{inv.description}</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B] tabular-nums">
                      Issued {formatDateShort(inv.createdAt)} · Ref: {inv.referenceCode} · Total:{' '}
                      <span className="font-mono font-semibold text-[#0F233C]">
                        {formatINR(inv.totalAmountINR)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        inv.paymentStatus === 'verified'
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {inv.paymentStatus}
                    </span>
                    {inv.paymentStatus === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onPayInvoice(inv)}
                        className="rounded-lg bg-[#1E4FD6] px-3 py-1.5 font-semibold text-white hover:bg-[#183FA8]"
                      >
                        Settle / UTR
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${inv.invoiceNo.replace(/\//g, '-')}.txt`,
                            [
                              'GLOBAL E-AUCTION PRIVATE LIMITED — COMMERCIAL GST INVOICE',
                              `Invoice No: ${inv.invoiceNo}`,
                              `Customer: ${inv.customerCompany} (${inv.customerEmail})`,
                              `Description: ${inv.description}`,
                              `Reference: ${inv.referenceCode}`,
                              `Base Amount: ${formatINR(inv.baseAmountINR)}`,
                              `GST Amount: ${formatINR(inv.gstAmountINR)}`,
                              `Total Paid: ${formatINR(inv.totalAmountINR)}`,
                              `Payment Method: ${inv.paymentMethod}${inv.utrNumber ? ` (UTR: ${inv.utrNumber})` : ''}`,
                              `Status: ${inv.paymentStatus.toUpperCase()}`,
                              `Date: ${formatDateTime(inv.createdAt)}`,
                            ].join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {filteredAuctionTx.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0F233C]">{tx.invoiceNo}</span>
                      <span className="font-semibold text-[#0F233C]">{tx.assetTitle}</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B] tabular-nums">
                      Auction {tx.auctionCode} · {formatDateShort(tx.date)} · Total (Incl. GST + TCS):{' '}
                      <span className="font-mono font-semibold text-[#0F233C]">
                        {formatINR(tx.totalAmount)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${tx.invoiceNo.replace(/\//g, '-')}.txt`,
                        generateInvoiceText(tx)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Tax Invoice</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Official Auction Catalogues & STCs */}
      {(filter === 'all' || filter === 'catalogues') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Gavel className="h-4 w-4 text-[#1E4FD6]" />
            <h3 className="font-display text-base font-bold text-[#0F233C]">
              Official Auction Catalogues &amp; Supporting Documents
            </h3>
          </div>

          {filteredAuctionDocs.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              Official auction catalogues and Special Terms &amp; Conditions (STCs) from your registered, active, or watched lots will appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredAuctionDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#1E4FD6]/25 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1E4FD6]">
                        {doc.kind}
                      </span>
                      <span className="font-semibold text-[#0F233C]">{doc.title}</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B]">
                      <span className="font-mono text-[#1E4FD6]">{doc.auctionCode}</span> ·{' '}
                      {doc.auctionTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDocError('');
                      void openOrDownloadMedia(doc.url, doc.title).catch((err) => {
                        setDocError(
                          (err as { message?: string }).message ||
                            'Unable to open document from cloud storage.'
                        );
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    {doc.external ? (
                      <FileText className="h-3.5 w-3.5" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>{doc.external ? 'Open Document' : 'Download Catalogue'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
