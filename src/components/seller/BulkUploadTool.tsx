import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Save,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext';
import { resolveCategoryFromList } from '../../data/categories';
import { uploadService } from '../../services/uploadService';
import { CreateListingPayload } from '../../services/listingService';
import { ListingCondition } from '../../types';
import { ResolvedImg } from '../common/ResolvedImg';

interface EditableBulkRow extends CreateListingPayload {
  tempId: string;
  include: boolean;
}

const DRAFT_STORAGE_KEY = 'gea_bulk_upload_draft_rows';

const CONDITIONS: ListingCondition[] = [
  'New / Unused',
  'Used Operational',
  'Refurbished',
  'Industrial Scrap / Arising',
];

function normalizeCondition(raw: string): ListingCondition {
  const lower = raw.toLowerCase();
  if (lower.includes('new')) return 'New / Unused';
  if (lower.includes('refurb')) return 'Refurbished';
  if (lower.includes('scrap') || lower.includes('arising')) return 'Industrial Scrap / Arising';
  return 'Used Operational';
}

export const BulkUploadTool: React.FC<{ onPublished?: (count: number) => void }> = ({
  onPublished,
}) => {
  const { categories, createBulkListings } = useMarketplace();
  const [rows, setRows] = useState<EditableBulkRow[]>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as EditableBulkRow[]) : [];
    } catch {
      return [];
    }
  });
  const [sharedImages, setSharedImages] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [rowServerErrors, setRowServerErrors] = useState<
    { rowIndex: number; message: string }[]
  >([]);

  const resolveCategorySlug = (input: string): string => {
    const match = resolveCategoryFromList(input, categories);
    return match ? match.slug : categories[0]?.slug || 'machinery';
  };

  const getRowValidationErrors = (row: EditableBulkRow): string[] => {
    const errs: string[] = [];
    if (!row.title || row.title.trim().length < 5) errs.push('Title >= 5 chars');
    if (!Number.isFinite(row.price) || row.price <= 0) errs.push('Price > 0');
    if (!row.description || row.description.trim().length < 10) errs.push('Desc >= 10 chars');
    if (!row.city.trim() || !row.state.trim()) errs.push('City & State required');
    return errs;
  };

  const handleDownloadTemplate = async () => {
    const sampleRows = [
      {
        Title: 'CNC Turning Center Haas ST-20 (2019)',
        CategorySlug: 'machinery',
        Subcategory: 'CNC & VMC Centers',
        MaterialType: 'Alloy Steel / Cast Iron',
        Condition: 'Used Operational',
        Price: 1850000,
        PriceUnit: 'Total Machine',
        Quantity: 1,
        Unit: 'Unit',
        City: 'Pune',
        State: 'Maharashtra',
        HSNCode: '84581100',
        GSTApplicable: 'Yes',
        Negotiable: 'Yes',
        Description: 'Operational CNC turning center available for immediate inspection at MIDC Bhosari.',
      },
      {
        Title: 'Bright Copper Millberry Wire Scrap Lot',
        CategorySlug: 'copper',
        Subcategory: 'Millberry Wire',
        MaterialType: '99.9% Electrolytic Copper',
        Condition: 'Industrial Scrap / Arising',
        Price: 745000,
        PriceUnit: 'Per MT',
        Quantity: 12,
        Unit: 'MT',
        City: 'Ahmedabad',
        State: 'Gujarat',
        HSNCode: '74040012',
        GSTApplicable: 'Yes',
        Negotiable: 'No',
        Description: 'Dry bright copper wire scrap packed in HDPE jumbo bags ready for weighbridge dispatch.',
      },
    ];
    try {
      const { downloadWorkbookXlsx } = await import('../../utils/spreadsheetUtils');
      await downloadWorkbookXlsx(
        [{ name: 'Products', rows: sampleRows }],
        'GEA-Bulk-Product-Template.xlsx'
      );
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Could not generate the Excel (.xlsx) template right now. Please try again.',
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    setRowServerErrors([]);
    try {
      const { readSpreadsheetFileToObjects } = await import('../../utils/spreadsheetUtils');
      const { rows: rawJson } = await readSpreadsheetFileToObjects(file);
      if (rawJson.length === 0) {
        setStatusMessage({ type: 'error', text: 'Spreadsheet contains zero data rows.' });
        return;
      }

      const parsed: EditableBulkRow[] = rawJson.slice(0, 100).map((r, idx) => {
        const title = String(r.Title || r.title || r['Product Title'] || '').trim();
        const categorySlug = resolveCategorySlug(
          String(r.CategorySlug || r.Category || r.categorySlug || r.category || '')
        );
        const city = String(r.City || r.city || 'Mumbai').trim();
        const state = String(r.State || r.state || 'Maharashtra').trim();
        const gstRaw = String(r.GSTApplicable ?? r.gstApplicable ?? 'Yes').toLowerCase();
        const negRaw = String(r.Negotiable ?? r.negotiable ?? 'Yes').toLowerCase();

        return {
          tempId: `bulk-${Date.now()}-${idx}`,
          include: true,
          title,
          categorySlug,
          subcategory: String(r.Subcategory || r.subcategory || '').trim(),
          materialType: String(r.MaterialType || r.materialType || '').trim(),
          condition: normalizeCondition(String(r.Condition || r.condition || 'Used Operational')),
          price: Number(r.Price || r.price || 0) || 0,
          priceUnit: String(r.PriceUnit || r.priceUnit || 'Total Lot').trim(),
          negotiable: negRaw !== 'no' && negRaw !== 'false' && negRaw !== '0',
          quantity: Math.max(1, Number(r.Quantity || r.quantity || 1) || 1),
          unit: String(r.Unit || r.unit || 'Unit').trim(),
          city,
          state,
          location: String(r.Location || r.location || `${city}, ${state}`).trim(),
          hsnCode: String(r.HSNCode || r.hsnCode || '').trim(),
          gstApplicable: gstRaw !== 'no' && gstRaw !== 'false' && gstRaw !== '0',
          description: String(r.Description || r.description || '').trim(),
          specifications: [],
          images: [],
        };
      });

      setRows(parsed);
      setStatusMessage({
        type: 'success',
        text: `Loaded ${parsed.length} row(s) from "${file.name}". Review inline validation before publishing.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error && err.message
            ? err.message
            : 'Could not read Excel/CSV file. Use .xlsx or .csv from the template.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleBatchPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const urls: string[] = [];
      for (const f of files.slice(0, 6 - sharedImages.length)) {
        const url = await uploadService.uploadImage(f, {
          visibility: 'public',
          purpose: 'listing_public',
        });
        urls.push(url);
      }
      setSharedImages((prev) => [...prev, ...urls].slice(0, 6));
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: (err as { message?: string }).message || 'Photo upload failed.',
      });
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleSaveDraft = () => {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(rows));
    setStatusMessage({
      type: 'success',
      text: `Saved ${rows.length} bulk draft row(s) to browser storage.`,
    });
  };

  const handlePublishValid = async () => {
    setStatusMessage(null);
    setRowServerErrors([]);
    const selected = rows.filter((r) => r.include);
    const valid = selected.filter((r) => getRowValidationErrors(r).length === 0);

    if (valid.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'No valid checked rows to publish. Fix highlighted fields first.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payloadRows: CreateListingPayload[] = valid.map(
        ({ tempId: _t, include: _i, ...rest }) => ({
          ...rest,
          images: rest.images.length > 0 ? rest.images : sharedImages,
        })
      );
      const res = await createBulkListings(payloadRows);
      setRowServerErrors(res.errors);
      setStatusMessage({
        type: res.createdCount > 0 ? 'success' : 'error',
        text: `Published ${res.createdCount} listing(s) live for ₹0${
          res.errorCount > 0 ? ` · ${res.errorCount} row(s) returned errors` : ''
        }.`,
      });
      if (res.createdCount > 0) {
        const failedIndices = new Set(res.errors.map((e) => e.rowIndex));
        const remaining = rows.filter((r, idx) => !r.include || failedIndices.has(idx));
        setRows(remaining);
        if (remaining.length === 0) {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
        onPublished?.(res.createdCount);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: (err as { message?: string }).message || 'Bulk upload failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const validCount = rows.filter((r) => r.include && getRowValidationErrors(r).length === 0).length;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#1E4FD6]">
              <FileSpreadsheet className="h-4 w-4" />
              <span>EXCEL / CSV BULK PRODUCT UPLOADER (UP TO 100 ITEMS)</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-[#0F233C]">
              Import Multiple Industrial Products at Once
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Download the template, fill up to 100 rows in Excel or CSV, preview &amp; edit inline,
              and publish all valid items with ₹0 listing fees.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Excel Template</span>
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F233C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162E4D]">
              <UploadCloud className="h-3.5 w-3.5 text-[#F29D38]" />
              <span>Upload .XLSX / .CSV</span>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Optional Batch Photos */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-[#E2E8F0] bg-[#F4F6F9] p-4">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <ImagePlus className="h-4 w-4 text-[#1E4FD6]" />
            <span>
              Optional Batch Photos ({sharedImages.length}/6 uploaded) — applied to imported rows
              without row-level images.
            </span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6]">
            <span>{uploadingPhotos ? 'Uploading...' : 'Add Batch Photos'}</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingPhotos || sharedImages.length >= 6}
              onChange={handleBatchPhotoUpload}
              className="hidden"
            />
          </label>
        </div>
        {sharedImages.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {sharedImages.map((url, idx) => (
              <div
                key={`${url}-${idx}`}
                className="relative h-14 w-14 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
              >
                <ResolvedImg src={url} alt={`Batch ${idx + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setSharedImages((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute right-0.5 top-0.5 rounded bg-[#0F233C]/80 p-0.5 text-white hover:bg-red-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs font-medium ${
            statusMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {rowServerErrors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
          <p className="font-bold">Server Row Errors:</p>
          <ul className="mt-1 list-disc pl-5">
            {rowServerErrors.map((err) => (
              <li key={err.rowIndex}>
                Row #{err.rowIndex + 1}: {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Editable Preview Grid */}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F4F6F9] px-5 py-3.5">
            <span className="text-xs font-bold text-[#0F233C]">
              Preview Table ({rows.length} rows · {validCount} ready to publish)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#1E4FD6]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={submitting || validCount === 0}
                onClick={handlePublishValid}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1941B3] disabled:opacity-60"
              >
                <span>
                  {submitting ? 'Publishing...' : `Publish ${validCount} Valid Rows`}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-white text-[#64748B]">
                  <th className="px-3 py-2.5 font-semibold">Use</th>
                  <th className="px-3 py-2.5 font-semibold">Title *</th>
                  <th className="px-3 py-2.5 font-semibold">Category</th>
                  <th className="px-3 py-2.5 font-semibold">Condition</th>
                  <th className="px-3 py-2.5 font-semibold">Price (₹) *</th>
                  <th className="px-3 py-2.5 font-semibold">Qty / Unit</th>
                  <th className="px-3 py-2.5 font-semibold">City *</th>
                  <th className="px-3 py-2.5 font-semibold">State *</th>
                  <th className="px-3 py-2.5 font-semibold">Description *</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((row) => {
                  const rowErrs = getRowValidationErrors(row);
                  return (
                    <tr key={row.tempId} className={rowErrs.length > 0 ? 'bg-red-50/40' : ''}>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={row.include}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId ? { ...r, include: e.target.checked } : r
                              )
                            )
                          }
                          className="h-4 w-4 rounded border-[#E2E8F0] text-[#1E4FD6]"
                        />
                      </td>
                      <td className="min-w-[200px] px-3 py-2.5">
                        <input
                          type="text"
                          value={row.title}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId ? { ...r, title: e.target.value } : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
                        />
                      </td>
                      <td className="min-w-[150px] px-3 py-2.5">
                        <select
                          value={row.categorySlug}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, categorySlug: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.slug}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="min-w-[140px] px-3 py-2.5">
                        <select
                          value={row.condition}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, condition: e.target.value as ListingCondition }
                                  : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
                        >
                          {CONDITIONS.map((cond) => (
                            <option key={cond} value={cond}>
                              {cond}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="w-28 px-3 py-2.5">
                        <input
                          type="number"
                          value={row.price}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, price: Number(e.target.value) || 0 }
                                  : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 font-mono text-xs text-[#0F172A]"
                        />
                      </td>
                      <td className="w-28 px-3 py-2.5">
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={row.quantity}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.tempId === row.tempId
                                    ? { ...r, quantity: Number(e.target.value) || 1 }
                                    : r
                                )
                              )
                            }
                            className="h-8 w-14 rounded border border-[#E2E8F0] bg-white px-1.5 font-mono text-xs"
                          />
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.tempId === row.tempId ? { ...r, unit: e.target.value } : r
                                )
                              )
                            }
                            className="h-8 w-14 rounded border border-[#E2E8F0] bg-white px-1.5 text-xs"
                          />
                        </div>
                      </td>
                      <td className="w-28 px-3 py-2.5">
                        <input
                          type="text"
                          value={row.city}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId ? { ...r, city: e.target.value } : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        />
                      </td>
                      <td className="w-28 px-3 py-2.5">
                        <input
                          type="text"
                          value={row.state}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId ? { ...r, state: e.target.value } : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        />
                      </td>
                      <td className="min-w-[200px] px-3 py-2.5">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.tempId === row.tempId ? { ...r, description: e.target.value } : r
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {rowErrs.length === 0 ? (
                          <span className="font-semibold text-emerald-700">Valid</span>
                        ) : (
                          <span className="font-semibold text-red-700">{rowErrs.join(', ')}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) => prev.filter((r) => r.tempId !== row.tempId))
                          }
                          className="text-[#64748B] hover:text-red-600"
                          aria-label="Remove row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
