import { GoogleGenAI, Type } from '@google/genai';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import readXlsxFile from 'read-excel-file/node';
import { INDUSTRIAL_CATEGORIES } from '../../src/data/categories.ts';
import {
  LEGACY_XLS_ERROR_MESSAGE,
  matrixToCsv,
  parseCsvToMatrix,
} from '../../src/utils/csvUtils.ts';
import type { ExtractedCatalogueLot } from '../../src/types/index.ts';

export interface ParsedCatalogueOutput {
  auctionTitle: string;
  companyName: string;
  auctionReferenceNo: string;
  auctionDate: string;
  closingDate: string;
  location: string;
  extractionMethod: 'gemini-ai' | 'structured-parser';
  extractionWarning?: string;
  lots: ExtractedCatalogueLot[];
}

const CATEGORY_SLUGS = INDUSTRIAL_CATEGORIES.map((c) => c.slug);

function guessCategorySlugFromText(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('copper') || lower.includes('millberry')) return 'copper';
  if (lower.includes('cable') || lower.includes('xlpe') || lower.includes('armoured'))
    return 'cable-scrap';
  if (lower.includes('aluminium') || lower.includes('aluminum')) return 'aluminium';
  if (lower.includes('stainless') || lower.includes('ss 304') || lower.includes('ss316'))
    return 'stainless-steel';
  if (lower.includes('gi ') || lower.includes('galvanized')) return 'gi-scrap';
  if (lower.includes('hms') || lower.includes('heavy melting')) return 'hms-scrap';
  if (lower.includes('ms scrap') || lower.includes('mild steel') || lower.includes('crca'))
    return 'ms-scrap';
  if (lower.includes('e-waste') || lower.includes('ewaste') || lower.includes('pcb') || lower.includes('it asset'))
    return 'e-waste';
  if (lower.includes('battery') || lower.includes('vrla') || lower.includes('lead acid'))
    return 'battery';
  if (lower.includes('plastic') || lower.includes('hdpe') || lower.includes('ldpe') || lower.includes('pp '))
    return 'plastic';
  if (lower.includes('paper') || lower.includes('kraft') || lower.includes('corrugated') || lower.includes('occ'))
    return 'paper';
  if (lower.includes('transformer') || lower.includes('switchgear') || lower.includes('dg set') || lower.includes('electrical'))
    return 'electrical-items';
  if (lower.includes('cnc') || lower.includes('lathe') || lower.includes('press') || lower.includes('machine'))
    return 'machinery';
  if (lower.includes('forklift') || lower.includes('boiler') || lower.includes('compressor') || lower.includes('chiller'))
    return 'industrial-equipment';
  if (lower.includes('conveyor') || lower.includes('crane') || lower.includes('factory'))
    return 'factory-equipment';
  return 'surplus-materials';
}

function extractReadableStringsFromLegacyDoc(buf: Buffer): string {
  // Extract readable UTF-16LE and ASCII text runs from legacy binary .doc files without corrupt control bytes
  const asciiRuns = buf
    .toString('latin1')
    .replace(/[^\x20-\x7E\r\n\t]/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();

  const utf16Runs = buf
    .toString('utf16le')
    .replace(/[^\x20-\x7E\r\n\t]/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();

  const combined = utf16Runs.length > asciiRuns.length ? utf16Runs : asciiRuns;
  return combined.slice(0, 40000);
}

async function readSpreadsheetSheets(
  buffer: Buffer,
  ext: string
): Promise<Array<{ name: string; matrix: unknown[][] }>> {
  if (ext === '.xls') {
    throw new Error(LEGACY_XLS_ERROR_MESSAGE);
  }
  if (ext === '.csv') {
    return [{ name: 'Sheet1', matrix: parseCsvToMatrix(buffer.toString('utf8')) }];
  }
  const sheets = await readXlsxFile(buffer);
  return sheets.map((s) => ({
    name: s.sheet || 'Sheet1',
    matrix: s.data as unknown[][],
  }));
}

async function extractDocumentText(
  buffer: Buffer,
  ext: string
): Promise<{ text: string; isPdf: boolean }> {
  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    const sheets = await readSpreadsheetSheets(buffer, ext);
    const sections: string[] = [];
    for (const sheet of sheets) {
      const csv = matrixToCsv(sheet.matrix);
      if (csv.trim()) {
        sections.push(`=== SHEET: ${sheet.name} ===\n${csv}`);
      }
    }
    return { text: sections.join('\n\n'), isPdf: false };
  }

  if (ext === '.docx') {
    const res = await mammoth.extractRawText({ buffer });
    return { text: res.value || '', isPdf: false };
  }

  if (ext === '.doc') {
    return { text: extractReadableStringsFromLegacyDoc(buffer), isPdf: false };
  }

  if (ext === '.pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return { text: (result.text || '').trim(), isPdf: true };
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  return { text: buffer.toString('utf8'), isPdf: false };
}

function computeUncertainFields(
  lot: Partial<ExtractedCatalogueLot>,
  header: { location: string; auctionDate: string; closingDate: string }
): string[] {
  const missing: string[] = [];
  if (!lot.lotNumber?.trim()) missing.push('lotNumber');
  if (!lot.title?.trim()) missing.push('title');
  if (!lot.materialDescription?.trim()) missing.push('materialDescription');
  if (lot.quantity === null || lot.quantity === undefined || Number.isNaN(lot.quantity))
    missing.push('quantity');
  if (!lot.unit?.trim()) missing.push('unit');
  if (!lot.hsnCode?.trim()) missing.push('hsnCode');
  if (lot.gstPercent === null || lot.gstPercent === undefined || Number.isNaN(lot.gstPercent))
    missing.push('gstPercent');
  if (lot.emdAmount === null || lot.emdAmount === undefined || Number.isNaN(lot.emdAmount))
    missing.push('emdAmount');
  if (!(lot.location || header.location)?.trim()) missing.push('location');
  if (!(lot.auctionDate || header.auctionDate)?.trim()) missing.push('auctionDate');
  if (!(lot.closingDate || header.closingDate)?.trim()) missing.push('closingDate');
  return missing;
}

function formatCellDateOrText(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  return String(val ?? '').trim();
}

async function deterministicFallbackParse(
  rawText: string,
  fileName: string,
  ext: string,
  buffer: Buffer
): Promise<ParsedCatalogueOutput> {
  const findField = (patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const m = rawText.match(pat);
      if (m && m[1]?.trim()) return m[1].trim().slice(0, 180);
    }
    return '';
  };

  let auctionTitle = findField([
    /auction\s*title\s*[:\-]\s*(.+)/i,
    /e-auction\s*notice\s*[:\-]?\s*(.+)/i,
    /subject\s*[:\-]\s*(.+)/i,
  ]);
  let companyName = findField([
    /company\s*(?:name)?\s*[:\-]\s*(.+)/i,
    /seller\s*(?:name|company)?\s*[:\-]\s*(.+)/i,
    /client\s*(?:name)?\s*[:\-]\s*(.+)/i,
  ]);
  let auctionReferenceNo = findField([
    /(?:auction\s*ref(?:erence)?(?:\s*no\.?)?|catalogue\s*no\.?|tender\s*no\.?)\s*[:\-]\s*([^\r\n]+)/i,
  ]);
  let location = findField([
    /(?:plant\s*)?location\s*[:\-]\s*([^\r\n]+)/i,
    /site\s*address\s*[:\-]\s*([^\r\n]+)/i,
  ]);
  let auctionDate = findField([
    /(?:auction\s*(?:start\s*)?date)\s*[:\-]\s*([^\r\n]+)/i,
    /start\s*date\s*[:\-]\s*([^\r\n]+)/i,
  ]);
  let closingDate = findField([
    /(?:closing\s*date|end\s*date|auction\s*end)\s*[:\-]\s*([^\r\n]+)/i,
  ]);

  const lots: ExtractedCatalogueLot[] = [];

  // Structured tabular parsing for Excel/CSV sheets (supports top metadata rows + dynamic header row)
  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    const sheets = await readSpreadsheetSheets(buffer, ext);
    const headerKeywords = [
      'lot',
      'material',
      'description',
      'item',
      'qty',
      'quantity',
      'unit',
      'uom',
      'hsn',
      'gst',
      'emd',
      'location',
      'date',
      'price',
    ];

    for (const sheet of sheets) {
      const matrix = sheet.matrix;

      // Find header row index
      let headerRowIdx = -1;
      for (let r = 0; r < Math.min(matrix.length, 25); r++) {
        const rowCells = (matrix[r] || []).map((c) => formatCellDateOrText(c).toLowerCase());
        const matches = rowCells.filter(
          (cell) => cell && headerKeywords.some((kw) => cell.includes(kw))
        ).length;
        const nonEmpty = rowCells.filter(Boolean).length;
        if (nonEmpty >= 3 && matches >= 3) {
          headerRowIdx = r;
          break;
        }
      }

      // Extract metadata key-value pairs from rows above the table header
      const metaLimit = headerRowIdx >= 0 ? headerRowIdx : Math.min(matrix.length, 15);
      for (let r = 0; r < metaLimit; r++) {
        const cells = (matrix[r] || []).map(formatCellDateOrText).filter(Boolean);
        if (cells.length >= 2) {
          const key = cells[0].toLowerCase();
          const val = cells[1];
          if (!auctionTitle && key.includes('title')) auctionTitle = val;
          else if (!companyName && (key.includes('company') || key.includes('seller')))
            companyName = val;
          else if (!auctionReferenceNo && (key.includes('ref') || key.includes('tender')))
            auctionReferenceNo = val;
          else if (!location && key.includes('location')) location = val;
          else if (!auctionDate && (key.includes('auction date') || key.includes('start')))
            auctionDate = val;
          else if (!closingDate && key.includes('closing')) closingDate = val;
        }
      }

      if (headerRowIdx >= 0) {
        const headers = (matrix[headerRowIdx] || []).map((c) =>
          formatCellDateOrText(c).toLowerCase()
        );
        for (let r = headerRowIdx + 1; r < matrix.length; r++) {
          const rawRow = matrix[r] || [];
          const cells = rawRow.map(formatCellDateOrText);
          if (cells.every((c) => !c)) continue;

          const pick = (keys: string[]): string => {
            for (let i = 0; i < headers.length; i++) {
              const h = headers[i];
              if (h && keys.some((kw) => h.includes(kw)) && cells[i]) {
                return cells[i];
              }
            }
            return '';
          };

          const pickNum = (keys: string[]): number | null => {
            const raw = pick(keys).replace(/[^0-9.]/g, '');
            if (!raw) return null;
            const n = Number(raw);
            return Number.isFinite(n) ? n : null;
          };

          const lotNo = pick(['lot no', 'lot_no', 'lot number', 'lot', 'sr']);
          const desc = pick(['material', 'description', 'item', 'asset', 'particular']);
          if (!desc && !lotNo) continue;

          const lot: ExtractedCatalogueLot = {
            tempId: `tmp-${sheet.name}-${r}-${Date.now()}`,
            lotNumber: lotNo,
            title: desc ? desc.slice(0, 90) : '',
            materialDescription: desc,
            categorySlug: desc ? guessCategorySlugFromText(desc) : '',
            quantity: pickNum(['qty', 'quantity', 'weight']),
            unit: pick(['unit', 'uom']),
            hsnCode: pick(['hsn']),
            gstPercent: pickNum(['gst']),
            emdAmount: pickNum(['emd', 'earnest']),
            startingPrice: pickNum(['reserve', 'start price', 'base price', 'price']),
            minIncrement: pickNum(['increment']),
            location: pick(['location', 'site', 'city']) || location,
            auctionDate: pick(['auction date', 'start date']) || auctionDate,
            closingDate: pick(['closing date', 'end date']) || closingDate,
            uncertainFields: [],
            include: true,
          };
          lot.uncertainFields = computeUncertainFields(lot, {
            location,
            auctionDate,
            closingDate,
          });
          lots.push(lot);
        }
      }
    }
  }

  // Attempt line-based Lot parsing for text/Word/PDF when not an Excel/CSV sheet
  if (lots.length === 0 && ext !== '.xlsx' && ext !== '.xls' && ext !== '.csv' && rawText.trim()) {
    const cleaned = rawText
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('=== SHEET:'))
      .join('\n');
    const lotBlocks = cleaned.split(
      /(?=(?:^|\n)\s*lot\s*(?:no\.?|number|#)?\s*[:\-]?\s*[A-Z0-9-]+)/i
    );
    for (const block of lotBlocks) {
      const lotMatch = block.match(/lot\s*(?:no\.?|number|#)?\s*[:\-]?\s*([A-Z0-9/-]+)/i);
      if (!lotMatch && lotBlocks.length > 1) continue;
      const lotNo = lotMatch?.[1]?.trim() || '';
      const qtyMatch = block.match(/(?:qty|quantity)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*([A-Za-z]+)?/i);
      const hsnMatch = block.match(/hsn(?:\s*code)?\s*[:\-]?\s*(\d{4,8})/i);
      const gstMatch = block.match(/gst\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*%?/i);
      const emdMatch = block.match(/emd\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d+)?)/i);
      const descMatch = block.match(
        /(?:material\s*description|description|item)\s*[:\-]\s*([^\r\n]+)/i
      );
      const locMatch = block.match(/location\s*[:\-]\s*([^\r\n]+)/i);

      const desc = (descMatch?.[1] || block.split('\n').slice(0, 2).join(' ')).trim().slice(0, 220);
      if (!lotNo && !desc) continue;

      const lot: ExtractedCatalogueLot = {
        tempId: `tmp-${lots.length}-${Date.now()}`,
        lotNumber: lotNo,
        title: desc.slice(0, 90),
        materialDescription: desc,
        categorySlug: desc ? guessCategorySlugFromText(desc) : '',
        quantity: qtyMatch ? Number(qtyMatch[1]) : null,
        unit: qtyMatch?.[2]?.trim() || '',
        hsnCode: hsnMatch?.[1] || '',
        gstPercent: gstMatch ? Number(gstMatch[1]) : null,
        emdAmount: emdMatch ? Number(emdMatch[1].replace(/,/g, '')) : null,
        startingPrice: null,
        minIncrement: null,
        location: locMatch?.[1]?.trim() || location,
        auctionDate,
        closingDate,
        uncertainFields: [],
        include: true,
      };
      lot.uncertainFields = computeUncertainFields(lot, {
        location,
        auctionDate,
        closingDate,
      });
      lots.push(lot);
    }
  }

  return {
    auctionTitle,
    companyName,
    auctionReferenceNo,
    auctionDate,
    closingDate,
    location,
    extractionMethod: 'structured-parser',
    extractionWarning: `Structured document parser extracted explicit fields from ${fileName}. Please review and fill any amber-highlighted missing fields before publishing.`,
    lots,
  };
}

export async function parseAuctionCatalogueDocument(params: {
  buffer: Buffer;
  fileName: string;
  ext: string;
  mimeType: string;
}): Promise<ParsedCatalogueOutput> {
  const { buffer, fileName, ext } = params;
  const { text: rawText, isPdf } = await extractDocumentText(buffer, ext);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return await deterministicFallbackParse(rawText, fileName, ext, buffer);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are a strict industrial auction catalogue extraction engine for GLOBAL E-AUCTION PRIVATE LIMITED.',
      'Extract auction catalogue header details and every individual auction lot present in the uploaded document.',
      'CRITICAL ANTI-HALLUCINATION RULE: Extract ONLY information explicitly stated in the source document.',
      'NEVER invent, guess, or fabricate missing values (such as HSN codes, GST percentages, EMD amounts, dates, quantities, prices, or company names).',
      'If any field is missing, blank, illegible, or uncertain, return an empty string "" for strings or null for numbers, AND list that field name inside `uncertainFields`.',
      `Allowed categorySlug values (pick best match only when clear from material description, else ""): ${CATEGORY_SLUGS.join(', ')}.`,
      'Output valid JSON matching the schema.',
    ].join(' ');

    const contentsParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (isPdf) {
      contentsParts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: buffer.toString('base64'),
        },
      });
    }

    contentsParts.push({
      text: `Original Filename: ${fileName}\n\nExtracted Document Text / Spreadsheet Rows:\n${
        rawText.slice(0, 45000) || '(No plain text extracted; inspect attached PDF if present.)'
      }`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: contentsParts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            auctionTitle: { type: Type.STRING },
            companyName: { type: Type.STRING },
            auctionReferenceNo: { type: Type.STRING },
            auctionDate: { type: Type.STRING },
            closingDate: { type: Type.STRING },
            location: { type: Type.STRING },
            extractionWarning: { type: Type.STRING },
            lots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  lotNumber: { type: Type.STRING },
                  title: { type: Type.STRING },
                  materialDescription: { type: Type.STRING },
                  categorySlug: { type: Type.STRING },
                  quantity: { type: Type.NUMBER, nullable: true },
                  unit: { type: Type.STRING },
                  hsnCode: { type: Type.STRING },
                  gstPercent: { type: Type.NUMBER, nullable: true },
                  emdAmount: { type: Type.NUMBER, nullable: true },
                  startingPrice: { type: Type.NUMBER, nullable: true },
                  minIncrement: { type: Type.NUMBER, nullable: true },
                  location: { type: Type.STRING },
                  auctionDate: { type: Type.STRING },
                  closingDate: { type: Type.STRING },
                  uncertainFields: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      },
    });

    const parsedJson = JSON.parse((response.text ?? '{}').trim()) as {
      auctionTitle?: string;
      companyName?: string;
      auctionReferenceNo?: string;
      auctionDate?: string;
      closingDate?: string;
      location?: string;
      extractionWarning?: string;
      lots?: Array<Record<string, unknown>>;
    };

    const headerLocation = String(parsedJson.location || '').trim();
    const headerAuctionDate = String(parsedJson.auctionDate || '').trim();
    const headerClosingDate = String(parsedJson.closingDate || '').trim();

    const lots: ExtractedCatalogueLot[] = (Array.isArray(parsedJson.lots) ? parsedJson.lots : []).map(
      (item, idx) => {
        const rawSlug = String(item.categorySlug || '').trim();
        const materialDesc = String(item.materialDescription || '').trim();
        const categorySlug = CATEGORY_SLUGS.includes(rawSlug)
          ? rawSlug
          : materialDesc
          ? guessCategorySlugFromText(materialDesc)
          : '';

        const baseLot: ExtractedCatalogueLot = {
          tempId: `ai-lot-${idx}-${Date.now()}`,
          lotNumber: String(item.lotNumber || '').trim(),
          title: String(item.title || materialDesc.slice(0, 90) || '').trim(),
          materialDescription: materialDesc,
          categorySlug,
          quantity: typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : null,
          unit: String(item.unit || '').trim(),
          hsnCode: String(item.hsnCode || '').trim(),
          gstPercent:
            typeof item.gstPercent === 'number' && Number.isFinite(item.gstPercent)
              ? item.gstPercent
              : null,
          emdAmount:
            typeof item.emdAmount === 'number' && Number.isFinite(item.emdAmount)
              ? item.emdAmount
              : null,
          startingPrice:
            typeof item.startingPrice === 'number' && Number.isFinite(item.startingPrice)
              ? item.startingPrice
              : null,
          minIncrement:
            typeof item.minIncrement === 'number' && Number.isFinite(item.minIncrement)
              ? item.minIncrement
              : null,
          location: String(item.location || headerLocation || '').trim(),
          auctionDate: String(item.auctionDate || headerAuctionDate || '').trim(),
          closingDate: String(item.closingDate || headerClosingDate || '').trim(),
          uncertainFields: Array.isArray(item.uncertainFields)
            ? item.uncertainFields.map((f) => String(f))
            : [],
          include: true,
        };

        const computedMissing = computeUncertainFields(baseLot, {
          location: headerLocation,
          auctionDate: headerAuctionDate,
          closingDate: headerClosingDate,
        });
        baseLot.uncertainFields = Array.from(
          new Set([...baseLot.uncertainFields, ...computedMissing])
        );
        return baseLot;
      }
    );

    return {
      auctionTitle: String(parsedJson.auctionTitle || '').trim(),
      companyName: String(parsedJson.companyName || '').trim(),
      auctionReferenceNo: String(parsedJson.auctionReferenceNo || '').trim(),
      auctionDate: headerAuctionDate,
      closingDate: headerClosingDate,
      location: headerLocation,
      extractionMethod: 'gemini-ai',
      extractionWarning: parsedJson.extractionWarning
        ? String(parsedJson.extractionWarning).trim()
        : undefined,
      lots,
    };
  } catch {
    const fallback = await deterministicFallbackParse(rawText, fileName, ext, buffer);
    fallback.extractionWarning =
      'AI extraction service is currently busy; structured document parser extracted explicit catalogue fields for review. Missing fields are highlighted and never invented.';
    return fallback;
  }
}
