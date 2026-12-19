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
import { useAuth } from '../../context/AuthContext';
import { enterpriseService } from '../../services/enterpriseService';
import { openOrDownloadMedia } from '../../services/mediaResolver';
import {
  AuctionLot,
  ListingOrder,
  MarketplaceListing,
  RevenueTransaction,
  VerificationRequest,
} from '../../types';
import {
  downloadTextFile,
  formatDateShort,
  formatDateTime,
  formatINR,
} from '../../utils/formatters';

interface SellerDocumentsPanelProps {
  sellerListings: MarketplaceListing[];
  sellerOrders: ListingOrder[];
  sellerAuctions: AuctionLot[];
  myInvoices: RevenueTransaction[];
  onOpenKycUpload: () => void;
  onSettlePlatformInvoice: (inv: RevenueTransaction) => void;
}

type DocCategory = 'all' | 'kyc' | 'sales_invoices' | 'platform_invoices' | 'product_docs';

export const SellerDocumentsPanel: React.FC<SellerDocumentsPanelProps> = ({
  sellerListings,
  sellerOrders,
  sellerAuctions,
  myInvoices,
  onOpenKycUpload,
  onSettlePlatformInvoice,
}) => {
  const { user } = useAuth();
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [verificationStatus, setVerificationStatus] = useState('unverified');
  const [loadingKyc, setLoadingKyc] = useState(true);
  const [filter, setFilter] = useState<DocCategory>('all');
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
      gstin: string;
      status: string;
      submittedAt: string;
    }[] = [];
    for (const req of verifications) {
      for (let i = 0; i < (req.documentUrls || []).length; i++) {
        const d = req.documentUrls[i];
        docs.push({
          id: `${req.id}-${i}`,
          label: d.label,
          url: d.url,
          gstin: req.gstin,
          status: req.status,
          submittedAt: req.submittedAt,
        });
      }
    }
    return docs;
  }, [verifications]);

  const productSpecDocs = useMemo(() => {
    const items: {
      id: string;
      name: string;
      url: string;
      sourceCode: string;
      sourceTitle: string;
      kind: 'Listing Spec Sheet' | 'Auction Catalogue';
    }[] = [];
    for (const l of sellerListings) {
      for (let i = 0; i < (l.documents || []).length; i++) {
        const doc = l.documents![i];
        items.push({
          id: `${l.id}-doc-${i}`,
          name: doc.name,
          url: doc.url,
          sourceCode: l.listingCode,
          sourceTitle: l.title,
          kind: 'Listing Spec Sheet',
        });
      }
    }
    for (const a of sellerAuctions) {
      if (a.catalogueFileUrl) {
        items.push({
          id: `${a.id}-cat`,
          name: a.catalogueFileName || `${a.auctionCode} Official Catalogue`,
          url: a.catalogueFileUrl,
          sourceCode: a.auctionCode,
          sourceTitle: a.title,
          kind: 'Auction Catalogue',
        });
      }
    }
    return items;
  }, [sellerListings, sellerAuctions]);

  const q = search.trim().toLowerCase();
  const filteredKyc = kycDocs.filter(
    (d) =>
      !q || d.label.toLowerCase().includes(q) || d.gstin.toLowerCase().includes(q)
  );
  const filteredSalesOrders = sellerOrders.filter(
    (o) =>
      !q ||
      o.orderCode.toLowerCase().includes(q) ||
      o.buyerCompany.toLowerCase().includes(q) ||
      o.listingTitle.toLowerCase().includes(q)
  );
  const filteredPlatformInvoices = myInvoices.filter(
    (inv) =>
      !q ||
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.description.toLowerCase().includes(q)
  );
  const filteredProductDocs = productSpecDocs.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.sourceCode.toLowerCase().includes(q) ||
      d.sourceTitle.toLowerCase().includes(q)
  );

  const totalCount =
    kycDocs.length +
    sellerOrders.length +
    myInvoices.length +
    productSpecDocs.length;

  const downloadSellerSaleGstInvoice = (ord: ListingOrder) => {
    downloadTextFile(
      `GST-SALE-${ord.orderCode}.txt`,
      [
        '============================================================',
        'TAX INVOICE / DISPATCH CHALLAN (SELLER COPY)',
        '============================================================',
        `Supplier Company : ${ord.sellerCompany} (${user?.gstin ? `GSTIN: ${user.gstin}` : 'GSTIN Registered'})`,
        `Buyer Company    : ${ord.buyerCompany}`,
        `Buyer Contact    : ${ord.buyerName} (${ord.buyerPhone} / ${ord.buyerEmail})`,
        `Delivery Address : ${ord.deliveryAddress}`,
        '------------------------------------------------------------',
        `Order Code       : ${ord.orderCode}`,
        `Listing Code     : ${ord.listingCode}`,
        `Item Description : ${ord.listingTitle}`,
        `Quantity         : ${ord.quantity} ${ord.unit}`,
        `Agreed Unit Rate : ${formatINR(ord.agreedUnitPriceINR)}`,
        `Taxable Subtotal : ${formatINR(ord.subtotalINR)}`,
        `GST (${ord.gstPercent}%)       : ${formatINR(ord.gstAmountINR)}`,
        `Platform Fee     : ${formatINR(ord.platformFeeINR)} (${ord.platformFeePercent}%)`,
        `Gross Buyer Total: ${formatINR(ord.grandTotalINR)}`,
        `Net Seller Value : ${formatINR(ord.subtotalINR + ord.gstAmountINR - ord.platformFeeINR)}`,
        '------------------------------------------------------------',
        `Payment Status   : ${ord.paymentStatus.toUpperCase()}${ord.paymentRef ? ` (Ref: ${ord.paymentRef})` : ''}`,
        `Dispatch Status  : ${ord.orderStatus.toUpperCase()}`,
        `Issued Date      : ${formatDateTime(ord.createdAt)}`,
        'Generated via GLOBAL E-MARKETPLACE (Global E-Auction Pvt. Ltd.)',
      ].join('\n')
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F233C]">
              GST Invoices &amp; Compliance Documents ({totalCount})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Manage GSTIN/PAN verification certificates, downloadable B2B sales GST invoices, platform tax invoices, and product technical datasheets.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenKycUpload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 text-xs font-semibold text-white hover:bg-[#183FA8] whitespace-nowrap"
          >
            <UploadCloud className="h-4 w-4" />
            <span>Upload Compliance / KYC Doc</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All (${totalCount})` },
                { id: 'sales_invoices', label: `Sales GST Invoices (${sellerOrders.length})` },
                { id: 'kyc', label: `KYC & GST/PAN (${kycDocs.length})` },
                { id: 'platform_invoices', label: `Platform Invoices (${myInvoices.length})` },
                { id: 'product_docs', label: `Spec Sheets & Catalogues (${productSpecDocs.length})` },
              ] as { id: DocCategory; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === t.id
                    ? 'border-[#0F233C] bg-[#0F233C] text-white'
                    : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B] hover:text-[#0F233C]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice, code, doc..."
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

      {/* 1. Sales GST Invoices */}
      {(filter === 'all' || filter === 'sales_invoices') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <FileCheck2 className="h-4 w-4 text-[#1E4FD6]" />
            <h3 className="font-display text-base font-bold text-[#0F233C]">
              Buyer Order Sales GST Invoices &amp; Dispatch Challans
            </h3>
          </div>
          {filteredSalesOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              No sales orders available to generate GST tax invoices yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredSalesOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#1E4FD6]">{ord.orderCode}</span>
                      <span className="font-semibold text-[#0F233C]">{ord.listingTitle}</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B] tabular-nums">
                      Buyer: {ord.buyerCompany} · Qty {ord.quantity} {ord.unit} · Subtotal{' '}
                      {formatINR(ord.subtotalINR)} + GST ({ord.gstPercent}%){' '}
                      {formatINR(ord.gstAmountINR)} · Issued {formatDateShort(ord.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSellerSaleGstInvoice(ord)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download GST Sale Invoice</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. KYC & Compliance Vault */}
      {(filter === 'all' || filter === 'kyc') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#1E4FD6]" />
              <h3 className="font-display text-base font-bold text-[#0F233C]">
                GSTIN, PAN &amp; Business Compliance Vault
              </h3>
            </div>
            <span className="rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#0F233C]">
              KYC: {verificationStatus}
            </span>
          </div>

          {loadingKyc ? (
            <p className="py-6 text-center text-xs text-[#64748B]">Loading KYC files...</p>
          ) : filteredKyc.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-xs text-[#64748B]">
                No GST/PAN certificates uploaded yet. Upload your GST registration and PAN card to earn the Verified Seller badge.
              </p>
              <button
                type="button"
                onClick={onOpenKycUpload}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-1.5 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6]"
              >
                <UploadCloud className="h-3.5 w-3.5 text-[#1E4FD6]" />
                <span>Upload GST / PAN Document</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredKyc.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0F233C]">{doc.label}</p>
                    <p className="mt-0.5 text-[#64748B] tabular-nums">
                      GSTIN <span className="font-mono">{doc.gstin}</span> · Uploaded{' '}
                      {formatDateTime(doc.submittedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        doc.status === 'approved'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : doc.status === 'rejected'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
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

      {/* 3. Platform Invoices */}
      {(filter === 'all' || filter === 'platform_invoices') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <h3 className="mb-4 border-b border-[#E2E8F0] pb-3 font-display text-base font-bold text-[#0F233C]">
            Platform Subscription &amp; Promotion GST Invoices ({filteredPlatformInvoices.length})
          </h3>
          {filteredPlatformInvoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              No platform invoices issued yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredPlatformInvoices.map((inv) => (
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
                      Issued {formatDateShort(inv.createdAt)} · Total{' '}
                      <span className="font-mono font-semibold text-[#0F233C]">
                        {formatINR(inv.totalAmountINR)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        inv.paymentStatus === 'verified'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {inv.paymentStatus}
                    </span>
                    {inv.paymentStatus === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onSettlePlatformInvoice(inv)}
                        className="rounded-lg bg-[#1E4FD6] px-3 py-1.5 font-semibold text-white hover:bg-[#183FA8]"
                      >
                        Pay / UTR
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
                              `Base: ${formatINR(inv.baseAmountINR)} | GST: ${formatINR(inv.gstAmountINR)} | Total: ${formatINR(inv.totalAmountINR)}`,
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
            </div>
          )}
        </div>
      )}

      {/* 4. Product Datasheets & Auction Catalogues */}
      {(filter === 'all' || filter === 'product_docs') && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Gavel className="h-4 w-4 text-[#1E4FD6]" />
            <h3 className="font-display text-base font-bold text-[#0F233C]">
              Uploaded Product Datasheets &amp; Auction Catalogues ({filteredProductDocs.length})
            </h3>
          </div>
          {filteredProductDocs.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B]">
              Attach PDF datasheets or test certificates while creating/editing any product listing to make them available here and on the public product page.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredProductDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#1E4FD6]/25 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1E4FD6]">
                        {doc.kind}
                      </span>
                      <span className="font-semibold text-[#0F233C]">{doc.name}</span>
                    </div>
                    <p className="mt-0.5 text-[#64748B]">
                      <span className="font-mono text-[#1E4FD6]">{doc.sourceCode}</span> ·{' '}
                      {doc.sourceTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDocError('');
                      void openOrDownloadMedia(doc.url, doc.name).catch((err) => {
                        setDocError(
                          (err as { message?: string }).message ||
                            'Unable to open document from cloud storage.'
                        );
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Open Document</span>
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
