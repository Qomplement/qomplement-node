/** Result from document extraction. */
export interface ExtractResult {
  /** Extracted key-value fields from the document. */
  fields: Record<string, any>;
  /** Tables found in the document. */
  tables: Array<Record<string, any>>;
  /** Detected document type (invoice, contract, form, etc.). */
  documentType?: string;
  /** Detected document language (en, es, pt, etc.). */
  language?: string;
  /** Extraction confidence score (0-100). */
  confidence?: number;
  /** Number of pages processed. */
  pagesProcessed: number;
  /** Processing time in milliseconds. */
  processingTimeMs: number;
  /** OCR model used. */
  model?: string;
  /** Full AI extraction detail. Only present when detail=true. */
  detail?: Record<string, any>;
  /** Text chunks if chunkSize was specified. */
  chunks?: Array<{ index: number; text: string; start: number; end: number; charCount: number }>;
  /** Job ID for reference. */
  jobId?: string;
  /** Raw API response. */
  raw?: Record<string, any>;
}

/** Detail about a single filled field. */
export interface FieldDetail {
  fieldName: string;
  value?: string;
  source?: string;
  confidence?: number;
}

/** Result from PDF form filling. */
export interface FillPDFResult {
  /** The filled PDF file as a Buffer. */
  fileBuffer: Buffer;
  /** Number of fields that were filled. */
  fieldsFilled: number;
  /** Total number of fillable fields in the PDF. */
  fieldsTotal: number;
  /** Per-field fill details. */
  fieldDetails: FieldDetail[];
  /** Job ID for reference. */
  jobId?: string;
}

/** Result from Excel filling. */
export interface FillExcelResult {
  /** The filled Excel file as a Buffer. */
  fileBuffer: Buffer;
  /** Number of cells written. */
  cellsWritten: number;
  /** List of sheet names that were modified. */
  sheetsModified: string[];
  /** Job ID for reference. */
  jobId?: string;
}

/** A processing job. */
export interface Job {
  id: string;
  type: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress?: { current: number; total: number; message?: string };
  result?: Record<string, any>;
  error?: { code?: string; message?: string };
  createdAt?: string;
  completedAt?: string;
  processingTimeMs?: number;
}

/** API usage statistics. */
export interface UsageInfo {
  period: string;
  requests: number;
  pagesProcessed: number;
  ocrTokens: number;
  structuringTokens: number;
  pdfsFilled: number;
  excelsFilled: number;
  dailyBreakdown: Array<{ date: string; requests: number; pages: number }>;
}

/** Options for the Qomplement client. */
export interface QomplementOptions {
  /** API base URL. Defaults to https://developer-api.qomplement.com */
  baseUrl?: string;
  /** Request timeout in milliseconds. Defaults to 300000 (5 min). */
  timeout?: number;
  /** Maximum time to wait for async jobs in milliseconds. Defaults to 600000 (10 min). */
  maxWait?: number;
}

/** Options for extract. */
export interface ExtractOptions {
  /** OCR model to use. */
  model?: string;
  /** JSON schema of target fields for guided extraction. */
  schema?: Array<Record<string, any>>;
  /** Output format (json, csv, xml). */
  outputFormat?: string;
  /** Include full AI extraction detail. */
  detail?: boolean;
  /** Split OCR text into chunks of this many characters. */
  chunkSize?: number;
  /** Overlap between chunks. */
  chunkOverlap?: number;
  /** If true (default), waits for async jobs to complete. */
  wait?: boolean;
}

/** Options for fill PDF. */
export interface FillPDFOptions {
  /** Source document(s) to extract data from. */
  source?: string | Buffer;
  /** Natural language instructions. */
  instructions?: string;
  /** Explicit field-value mappings. */
  fieldMappings?: Record<string, any>;
  /** Flatten the filled PDF (default true). */
  flatten?: boolean;
  /** OCR model for source document processing. */
  model?: string;
  /** If true (default), waits for async jobs to complete. */
  wait?: boolean;
}

/** Options for fill Excel. */
export interface FillExcelOptions {
  /** Source document(s) to extract data from. */
  source?: string | Buffer;
  /** Natural language instructions. */
  instructions?: string;
  /** Fill mode: "smart", "append", or "overwrite". */
  fillMode?: string;
  /** OCR model for source document processing. */
  model?: string;
  /** If true (default), waits for async jobs to complete. */
  wait?: boolean;
}
