import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileArchive,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { auth, formatAppErrorMessage } from '../../firebase';

interface ManagementReviewItem {
  number: number;
  filename: string;
  title: string;
  routeOrSection: string;
  viewport: string;
  source: 'actual_app' | 'isolated_preview_harness';
  sourceLabel: string;
  notes: string;
  width: number;
  height: number;
  sizeBytes: number;
  updatedAt: string;
}

interface ManagementReviewManifest {
  generatedAt: string;
  totalCount: number;
  actualAppCount: number;
  previewHarnessCount: number;
  items: ManagementReviewItem[];
}

interface AdminManagementReviewCardProps {
  onExportZip: () => Promise<void> | void;
  exportingZip: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const idToken = await auth.currentUser?.getIdToken().catch(() => null);
  return idToken ? { Authorization: `Bearer ${idToken}` } : {};
}

export const AdminManagementReviewCard: React.FC<AdminManagementReviewCardProps> = ({
  onExportZip,
  exportingZip,
  onNotify,
  onError,
}) => {
  const [manifest, setManifest] = useState<ManagementReviewManifest | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(true);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [fullScale, setFullScale] = useState(false);

  const createdUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!import.meta.env.DEV) {
      setLoadingManifest(false);
      return;
    }

    let cancelled = false;

    async function loadReviewPackage() {
      try {
        const headers = await buildAuthHeaders();
        const res = await fetch('/api/management-review/manifest', {
          method: 'GET',
          headers,
          credentials: 'include',
        });
        if (!res.ok) {
          if (!cancelled) setManifest(null);
          return;
        }
        const data = (await res.json()) as ManagementReviewManifest;
        if (!cancelled && Array.isArray(data.items) && data.items.length > 0) {
          setManifest(data);
          await Promise.all(
            data.items.map(async (item) => {
              try {
                const imgRes = await fetch(
                  `/api/management-review/screenshots/${encodeURIComponent(item.filename)}`,
                  { method: 'GET', headers, credentials: 'include' }
                );
                if (!imgRes.ok) return;
                const blob = await imgRes.blob();
                const objUrl = URL.createObjectURL(blob);
                if (cancelled) {
                  URL.revokeObjectURL(objUrl);
                  return;
                }
                createdUrlsRef.current.push(objUrl);
                setBlobUrls((prev) => ({ ...prev, [item.filename]: objUrl }));
              } catch {
                // Individual preview failures leave the direct download button usable.
              }
            })
          );
        }
      } catch {
        if (!cancelled) setManifest(null);
      } finally {
        if (!cancelled) setLoadingManifest(false);
      }
    }

    void loadReviewPackage();

    return () => {
      cancelled = true;
      for (const url of createdUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      createdUrlsRef.current = [];
    };
  }, []);

  const items = manifest?.items ?? [];

  const handleCloseLightbox = useCallback(() => {
    setActiveIndex(null);
    setFullScale(false);
  }, []);

  useEffect(() => {
    if (activeIndex === null || items.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseLightbox();
      } else if (event.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % items.length));
        setFullScale(false);
      } else if (event.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + items.length) % items.length));
        setFullScale(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length, handleCloseLightbox]);

  const handleDownloadSingle = async (item: ManagementReviewItem) => {
    setDownloadingFile(item.filename);
    try {
      const existingUrl = blobUrls[item.filename];
      if (existingUrl) {
        const link = document.createElement('a');
        link.href = existingUrl;
        link.download = item.filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      const headers = await buildAuthHeaders();
      const res = await fetch(
        `/api/management-review/screenshots/${encodeURIComponent(item.filename)}?download=1`,
        { method: 'GET', headers, credentials: 'include' }
      );
      if (!res.ok) {
        throw new Error('Unable to download screenshot.');
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, item.filename);
    } catch (err) {
      onError(formatAppErrorMessage(err, `Unable to download ${item.filename}.`));
    } finally {
      setDownloadingFile(null);
    }
  };

  const handleDownloadAllScreenshots = async () => {
    setDownloadingAll(true);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch('/api/management-review/screenshots.zip', {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(errData.message || 'Unable to package review screenshots.');
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, 'global-e-marketplace-management-screenshots.zip');
      onNotify(
        `All ${manifest?.totalCount ?? items.length} management review screenshots downloaded (.zip).`
      );
    } catch (err) {
      onError(formatAppErrorMessage(err, 'Unable to download review screenshots archive.'));
    } finally {
      setDownloadingAll(false);
    }
  };

  if (!import.meta.env.DEV || loadingManifest || !manifest) {
    return null;
  }

  const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;
  const activeUrl = activeItem ? blobUrls[activeItem.filename] : undefined;

  return (
    <div className="mt-6 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="min-w-0 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F233C]">
            <ImageIcon className="h-4 w-4 text-[#7A5912]" />
            <span>Management Review Screenshots &amp; Source Code Package (Dev Preview Only)</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
            High-resolution captures verified before production approval ({manifest.actualAppCount}{' '}
            actual application screenshots and {manifest.previewHarnessCount} isolated preview
            harness screenshot). Strictly restricted to authenticated Super Admins and excluded from
            public builds and source exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingAll}
            onClick={handleDownloadAllScreenshots}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F233C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#152D4B] disabled:opacity-60"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>
              {downloadingAll
                ? 'Packaging PNGs...'
                : `Download All ${manifest.totalCount} Screenshots (.zip)`}
            </span>
          </button>
          <button
            type="button"
            disabled={exportingZip}
            onClick={() => void onExportZip()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E4FD6] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-60"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{exportingZip ? 'Exporting ZIP...' : 'Download Complete Source Code (.zip)'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item, idx) => {
          const previewUrl = blobUrls[item.filename];
          const isHarness = item.source === 'isolated_preview_harness';
          return (
            <article
              key={item.filename}
              className="flex flex-col overflow-hidden rounded-xl border border-[#DCE3ED] bg-white"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setFullScale(false);
                }}
                aria-label={`View full-size screenshot ${item.number}: ${item.title}`}
                className="group relative aspect-[16/10] w-full overflow-hidden border-b border-[#E2E8F0] bg-[#0F233C]/5 text-left"
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`${item.title} — ${item.sourceLabel}`}
                    className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.015]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-[#64748B]">
                    Loading preview...
                  </div>
                )}
                <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-[#091729]/85 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Eye className="h-3 w-3" />
                  <span>Inspect Full Size</span>
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#7A5912] tabular-nums">
                      #{String(item.number).padStart(2, '0')}
                    </span>
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                        isHarness
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      {item.sourceLabel}
                    </span>
                  </div>
                  <h3 className="font-display text-[13.5px] font-bold leading-snug text-[#091729]">
                    {item.title}
                  </h3>
                  <p className="font-mono text-[10.5px] text-[#64748B] break-all">
                    {item.filename}
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    {item.width > 0 ? `${item.width} × ${item.height} px · ` : ''}
                    {formatBytes(item.sizeBytes)} · {item.viewport}
                  </p>
                  {isHarness && (
                    <p className="rounded border border-amber-200 bg-amber-50/70 px-2 py-1.5 text-[10.5px] leading-relaxed text-amber-950">
                      Captured from an isolated, read-only local preview harness rendering the real
                      Admin component with default copy only (zero live writes; harness removed
                      after capture).
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setFullScale(false);
                    }}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingFile === item.filename}
                    onClick={() => void handleDownloadSingle(item)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F233C] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#1E4FD6] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{downloadingFile === item.filename ? 'Saving...' : 'Download PNG'}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Screenshot ${activeItem.number}: ${activeItem.title}`}
          className="fixed inset-0 z-50 flex flex-col bg-[#091729]/95 text-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1B3554] bg-[#091729] px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#E5D1A4] tabular-nums">
                  {String(activeItem.number).padStart(2, '0')} /{' '}
                  {String(items.length).padStart(2, '0')}
                </span>
                <h4 className="font-display text-sm font-bold text-white">{activeItem.title}</h4>
                <span
                  className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                    activeItem.source === 'isolated_preview_harness'
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  }`}
                >
                  {activeItem.sourceLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">
                {activeItem.routeOrSection} · {activeItem.width} × {activeItem.height} px ·{' '}
                {formatBytes(activeItem.sizeBytes)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveIndex((prev) =>
                    prev === null ? null : (prev - 1 + items.length) % items.length
                  );
                  setFullScale(false);
                }}
                aria-label="Previous screenshot"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2B4B72] bg-[#0F233C] text-white hover:border-[#C9972C]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveIndex((prev) => (prev === null ? null : (prev + 1) % items.length));
                  setFullScale(false);
                }}
                aria-label="Next screenshot"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2B4B72] bg-[#0F233C] text-white hover:border-[#C9972C]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setFullScale((prev) => !prev)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2B4B72] bg-[#0F233C] px-2.5 text-xs font-semibold text-white hover:border-[#C9972C]"
              >
                {fullScale ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Fit Width</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Native 1:1</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSingle(activeItem)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1E4FD6] px-3 text-xs font-semibold text-white hover:bg-[#183FA8]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={handleCloseLightbox}
                aria-label="Close preview"
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#2B4B72] bg-[#0F233C] px-2.5 text-xs font-semibold text-white hover:border-rose-400"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <div className="mx-auto flex min-h-full items-start justify-center">
              {activeUrl ? (
                <img
                  src={activeUrl}
                  alt={activeItem.title}
                  className={
                    fullScale
                      ? 'max-w-none rounded border border-[#1B3554] shadow-2xl'
                      : 'h-auto max-w-full rounded border border-[#1B3554] shadow-2xl'
                  }
                />
              ) : (
                <p className="mt-16 text-sm text-slate-300">Loading high-resolution screenshot...</p>
              )}
            </div>
          </div>

          <div className="border-t border-[#1B3554] bg-[#091729] px-4 py-2 text-center text-[11px] text-slate-300">
            {activeItem.notes}
          </div>
        </div>
      )}
    </div>
  );
};
