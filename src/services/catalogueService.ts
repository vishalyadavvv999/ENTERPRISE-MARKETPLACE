import { AuctionLot, CatalogueImport, ExtractedCatalogueLot } from '../types';
import { apiClient } from './apiClient';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read catalogue file.'));
    reader.readAsDataURL(file);
  });
}

export interface CreateManualCataloguePayload {
  auctionTitle: string;
  companyName: string;
  auctionReferenceNo?: string;
  auctionDate?: string;
  closingDate?: string;
  location: string;
  lots?: ExtractedCatalogueLot[];
  file?: File;
}

export const catalogueService = {
  async list(): Promise<CatalogueImport[]> {
    const { data } = await apiClient.get<{ catalogues: CatalogueImport[] }>(
      '/admin/catalogues'
    );
    return data.catalogues;
  },

  async createManual(payload: CreateManualCataloguePayload): Promise<CatalogueImport> {
    let attachment: { fileName: string; mimeType: string; dataBase64: string } | undefined;
    if (payload.file) {
      if (payload.file.size > 12 * 1024 * 1024) {
        throw new Error('Catalogue file must be 12 MB or smaller.');
      }
      attachment = {
        fileName: payload.file.name,
        mimeType: payload.file.type || 'application/octet-stream',
        dataBase64: await readFileAsBase64(payload.file),
      };
    }

    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>('/admin/catalogues', {
      auctionTitle: payload.auctionTitle,
      companyName: payload.companyName,
      auctionReferenceNo: payload.auctionReferenceNo,
      auctionDate: payload.auctionDate,
      closingDate: payload.closingDate,
      location: payload.location,
      lots: payload.lots,
      ...(attachment || {}),
    });
    return data.catalogue;
  },

  async uploadAndParse(file: File): Promise<CatalogueImport> {
    if (file.size > 12 * 1024 * 1024) {
      throw new Error('Catalogue file must be 12 MB or smaller.');
    }
    const dataBase64 = await readFileAsBase64(file);
    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>(
      '/admin/catalogues/parse',
      {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64,
      },
      { timeout: 60000 }
    );
    return data.catalogue;
  },

  async updateDraft(
    id: string,
    payload: {
      auctionTitle: string;
      companyName: string;
      auctionReferenceNo: string;
      auctionDate: string;
      closingDate: string;
      location: string;
      lots: ExtractedCatalogueLot[];
      versionNote?: string;
      file?: File;
    }
  ): Promise<CatalogueImport> {
    let attachment: { fileName: string; mimeType: string; dataBase64: string } | undefined;
    if (payload.file) {
      if (payload.file.size > 12 * 1024 * 1024) {
        throw new Error('Catalogue file must be 12 MB or smaller.');
      }
      attachment = {
        fileName: payload.file.name,
        mimeType: payload.file.type || 'application/octet-stream',
        dataBase64: await readFileAsBase64(payload.file),
      };
    }

    const { data } = await apiClient.put<{ catalogue: CatalogueImport }>(
      `/admin/catalogues/${encodeURIComponent(id)}`,
      {
        auctionTitle: payload.auctionTitle,
        companyName: payload.companyName,
        auctionReferenceNo: payload.auctionReferenceNo,
        auctionDate: payload.auctionDate,
        closingDate: payload.closingDate,
        location: payload.location,
        lots: payload.lots,
        versionNote: payload.versionNote,
        ...(attachment || {}),
      }
    );
    return data.catalogue;
  },

  async restoreVersion(id: string, version: number): Promise<CatalogueImport> {
    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>(
      `/admin/catalogues/${encodeURIComponent(id)}/restore-version`,
      { version }
    );
    return data.catalogue;
  },

  async addDocument(
    id: string,
    payload: {
      name: string;
      url: string;
      docType: 'catalogue_pdf' | 'excel_sheet' | 'auction_stc' | 'inspection_report' | 'image';
    }
  ): Promise<CatalogueImport> {
    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>(
      `/admin/catalogues/${encodeURIComponent(id)}/documents`,
      payload
    );
    return data.catalogue;
  },

  async deleteDocument(id: string, docId: string): Promise<CatalogueImport> {
    const { data } = await apiClient.delete<{ catalogue: CatalogueImport }>(
      `/admin/catalogues/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`
    );
    return data.catalogue;
  },

  async approveAndPublish(
    id: string,
    payload: {
      auctionTitle: string;
      companyName: string;
      auctionReferenceNo: string;
      auctionDate: string;
      closingDate: string;
      location: string;
      lots: ExtractedCatalogueLot[];
      publishStatus: 'upcoming' | 'live';
    }
  ): Promise<{ catalogue: CatalogueImport; publishedLots: AuctionLot[] }> {
    const { data } = await apiClient.post<{
      catalogue: CatalogueImport;
      publishedLots: AuctionLot[];
    }>(`/admin/catalogues/${encodeURIComponent(id)}/approve`, payload);
    return data;
  },

  async unpublish(id: string): Promise<CatalogueImport> {
    const { data } = await apiClient.post<{ catalogue: CatalogueImport }>(
      `/admin/catalogues/${encodeURIComponent(id)}/unpublish`
    );
    return data.catalogue;
  },

  async remove(id: string, permanent = false): Promise<void> {
    await apiClient.delete(`/admin/catalogues/${encodeURIComponent(id)}`, {
      params: permanent ? { permanent: 'true' } : undefined,
    });
  },
};
