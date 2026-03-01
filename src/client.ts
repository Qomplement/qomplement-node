import * as fs from "fs";
import * as path from "path";
import type {
  ExtractResult,
  FillPDFResult,
  FillExcelResult,
  Job,
  UsageInfo,
  QomplementOptions,
  ExtractOptions,
  FillPDFOptions,
  FillExcelOptions,
  FieldDetail,
} from "./types";
import {
  QomplementError,
  AuthenticationError,
  RateLimitError,
  NotFoundError,
  ValidationError,
  TimeoutError,
} from "./errors";

const DEFAULT_BASE_URL = "https://developer-api.qomplement.com";
const DEFAULT_TIMEOUT = 300_000;
const DEFAULT_MAX_WAIT = 600_000;
const POLL_INTERVAL = 2_000;

/**
 * Qomplement StructDatafy API client.
 *
 * @example
 * ```ts
 * const client = new Qomplement("sd_your_api_key");
 * const result = await client.extract("document.pdf");
 * console.log(result.fields);
 * ```
 */
export class Qomplement {
  private apiKey: string;
  private baseUrl: string;
  private timeout: number;
  private maxWait: number;

  constructor(apiKey?: string, options?: QomplementOptions) {
    this.apiKey = apiKey || process.env.QOMPLEMENT_API_KEY || "";
    if (!this.apiKey) {
      throw new AuthenticationError(
        "API key is required. Pass it directly or set QOMPLEMENT_API_KEY environment variable."
      );
    }
    this.baseUrl = (options?.baseUrl || process.env.QOMPLEMENT_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
    this.timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    this.maxWait = options?.maxWait ?? DEFAULT_MAX_WAIT;
  }

  // ------------------------------------------------------------------
  // Extract
  // ------------------------------------------------------------------

  /**
   * Extract structured data from a document.
   *
   * @param file - File path (string) or Buffer with file contents.
   * @param options - Extraction options.
   * @returns ExtractResult with extracted fields, tables, and metadata.
   *
   * @example
   * ```ts
   * const result = await client.extract("invoice.pdf");
   * console.log(result.fields);
   * ```
   */
  async extract(file: string | Buffer, options?: ExtractOptions): Promise<ExtractResult | Job> {
    const { blob, filename } = this.prepareFile(file);
    const wait = options?.wait !== false;

    const form = new FormData();
    form.append("file", blob, filename);
    if (options?.model) form.append("model", options.model);
    if (options?.schema) form.append("schema", JSON.stringify(options.schema));
    if (options?.outputFormat) form.append("output_format", options.outputFormat);
    if (options?.detail) form.append("detail", "true");
    if (options?.chunkSize) form.append("chunk_size", String(options.chunkSize));
    if (options?.chunkOverlap) form.append("chunk_overlap", String(options.chunkOverlap));

    const resp = await this.request("POST", "/v1/extract", form);

    if (resp.status === "processing" && wait) {
      const result = await this.waitForJob(resp.id);
      return this.parseExtractResult(result, resp.id);
    } else if (resp.status === "processing") {
      return { id: resp.id, type: "extract", status: "processing", createdAt: resp.created_at } as Job;
    }

    return this.parseExtractResult(resp.result, resp.id);
  }

  // ------------------------------------------------------------------
  // Fill PDF
  // ------------------------------------------------------------------

  /**
   * Fill a PDF form using source documents, instructions, or explicit mappings.
   *
   * @example
   * ```ts
   * const result = await client.fillPDF("form.pdf", {
   *   instructions: "Fill client name as 'Acme Corp'",
   * });
   * fs.writeFileSync("filled.pdf", result.fileBuffer);
   * ```
   */
  async fillPDF(target: string | Buffer, options?: FillPDFOptions): Promise<FillPDFResult | Job> {
    if (!options?.source && !options?.instructions && !options?.fieldMappings) {
      throw new ValidationError("Provide at least one of: source, instructions, or fieldMappings");
    }

    const wait = options?.wait !== false;
    const { blob: targetBlob, filename: targetName } = this.prepareFile(target, "target.pdf");

    const form = new FormData();
    form.append("target_pdf", targetBlob, targetName);
    form.append("flatten", options?.flatten !== false ? "true" : "false");
    if (options?.model) form.append("model", options.model);
    if (options?.instructions) form.append("instructions", options.instructions);
    if (options?.fieldMappings) form.append("field_mappings", JSON.stringify(options.fieldMappings));

    if (options?.source) {
      const { blob, filename } = this.prepareFile(options.source);
      form.append("source_files", blob, filename);
    }

    const resp = await this.request("POST", "/v1/fill/pdf", form);

    if (resp.status === "processing" && wait) {
      const result = await this.waitForJob(resp.id);
      return this.downloadFillResult(resp.id, "pdf", result) as Promise<FillPDFResult>;
    } else if (resp.status === "processing") {
      return { id: resp.id, type: "fill_pdf", status: "processing", createdAt: resp.created_at } as Job;
    }

    return this.downloadFillResult(resp.id, "pdf", resp.result) as Promise<FillPDFResult>;
  }

  // ------------------------------------------------------------------
  // Fill Excel
  // ------------------------------------------------------------------

  /**
   * Fill an Excel template using source documents or instructions.
   *
   * @example
   * ```ts
   * const result = await client.fillExcel("template.xlsx", {
   *   source: "invoice.pdf",
   * });
   * fs.writeFileSync("filled.xlsx", result.fileBuffer);
   * ```
   */
  async fillExcel(target: string | Buffer, options?: FillExcelOptions): Promise<FillExcelResult | Job> {
    if (!options?.source && !options?.instructions) {
      throw new ValidationError("Provide at least one of: source or instructions");
    }

    const wait = options?.wait !== false;
    const { blob: targetBlob, filename: targetName } = this.prepareFile(target, "target.xlsx");

    const form = new FormData();
    form.append("target_excel", targetBlob, targetName);
    form.append("fill_mode", options?.fillMode || "smart");
    if (options?.model) form.append("model", options.model);
    if (options?.instructions) form.append("instructions", options.instructions);

    if (options?.source) {
      const { blob, filename } = this.prepareFile(options.source);
      form.append("source_files", blob, filename);
    }

    const resp = await this.request("POST", "/v1/fill/excel", form);

    if (resp.status === "processing" && wait) {
      const result = await this.waitForJob(resp.id);
      return this.downloadFillResult(resp.id, "excel", result) as Promise<FillExcelResult>;
    } else if (resp.status === "processing") {
      return { id: resp.id, type: "fill_excel", status: "processing", createdAt: resp.created_at } as Job;
    }

    return this.downloadFillResult(resp.id, "excel", resp.result) as Promise<FillExcelResult>;
  }

  // ------------------------------------------------------------------
  // Jobs
  // ------------------------------------------------------------------

  /** Get the status of a processing job. */
  async getJob(jobId: string): Promise<Job> {
    const resp = await this.request("GET", `/v1/jobs/${jobId}`);
    return {
      id: resp.id,
      type: resp.type,
      status: resp.status,
      progress: resp.progress,
      result: resp.result,
      error: resp.error,
      createdAt: resp.created_at,
      completedAt: resp.completed_at,
      processingTimeMs: resp.processing_time_ms,
    };
  }

  /** List your processing jobs. */
  async listJobs(options?: { status?: string; type?: string; limit?: number }): Promise<Job[]> {
    const params = new URLSearchParams();
    if (options?.status) params.set("status", options.status);
    if (options?.type) params.set("type", options.type);
    if (options?.limit) params.set("limit", String(options.limit));

    const qs = params.toString();
    const resp = await this.request("GET", `/v1/jobs${qs ? "?" + qs : ""}`);
    return (resp.jobs || []).map((j: any) => ({
      id: j.id,
      type: j.type,
      status: j.status,
      progress: j.progress,
      result: j.result,
      error: j.error,
      createdAt: j.created_at,
      completedAt: j.completed_at,
      processingTimeMs: j.processing_time_ms,
    }));
  }

  /** Download the filled file from a completed fill job. */
  async download(jobId: string): Promise<Buffer> {
    const resp = await fetch(`${this.baseUrl}/v1/jobs/${jobId}/download`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(this.timeout),
    });

    if (resp.status === 401) throw new AuthenticationError("Invalid API key", 401);
    if (resp.status === 404) throw new NotFoundError(`Job ${jobId} not found or has no downloadable file`, 404);
    if (!resp.ok) throw new QomplementError(`Download failed: ${resp.status}`, resp.status);

    return Buffer.from(await resp.arrayBuffer());
  }

  // ------------------------------------------------------------------
  // Usage
  // ------------------------------------------------------------------

  /** Get your API usage statistics. */
  async usage(period: string = "current_month"): Promise<UsageInfo> {
    const resp = await this.request("GET", `/v1/usage?period=${encodeURIComponent(period)}`);
    return {
      period: resp.period,
      requests: resp.requests || 0,
      pagesProcessed: resp.pages_processed || 0,
      ocrTokens: resp.ocr_tokens || 0,
      structuringTokens: resp.structuring_tokens || 0,
      pdfsFilled: resp.pdfs_filled || 0,
      excelsFilled: resp.excels_filled || 0,
      dailyBreakdown: resp.daily_breakdown || [],
    };
  }

  // ------------------------------------------------------------------
  // Info
  // ------------------------------------------------------------------

  /** List available models. */
  async models(): Promise<Array<Record<string, any>>> {
    const resp = await this.request("GET", "/v1/models");
    return resp.models || [];
  }

  /** List supported file formats. */
  async formats(): Promise<Record<string, any>> {
    return this.request("GET", "/v1/formats");
  }

  // ------------------------------------------------------------------
  // Internal helpers
  // ------------------------------------------------------------------

  private async request(method: string, path: string, body?: FormData): Promise<any> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "User-Agent": "qomplement-node/0.1.0",
    };

    const resp = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(this.timeout),
    });

    if (resp.status === 401) throw new AuthenticationError("Invalid API key", 401);
    if (resp.status === 403) {
      const data = await resp.json().catch(() => ({}));
      throw new AuthenticationError(data.detail || "Forbidden", 403);
    }
    if (resp.status === 404) {
      const data = await resp.json().catch(() => ({}));
      throw new NotFoundError(data.detail || "Not found", 404);
    }
    if (resp.status === 422) {
      const data = await resp.json().catch(() => ({}));
      throw new ValidationError(String(data.detail || "Validation error"), 422);
    }
    if (resp.status === 429) {
      const retryAfter = parseInt(resp.headers.get("Retry-After") || "60");
      throw new RateLimitError("Rate limit exceeded", retryAfter, 429);
    }
    if (resp.status >= 500) {
      throw new QomplementError(`Server error: ${resp.status}`, resp.status);
    }

    if (!resp.ok) {
      throw new QomplementError(`Request failed: ${resp.status}`, resp.status);
    }

    return resp.json();
  }

  private prepareFile(file: string | Buffer, defaultName?: string): { blob: Blob; filename: string } {
    if (typeof file === "string") {
      if (!fs.existsSync(file)) {
        throw new Error(`File not found: ${file}`);
      }
      const buffer = fs.readFileSync(file);
      return { blob: new Blob([new Uint8Array(buffer)]), filename: path.basename(file) };
    } else {
      return { blob: new Blob([new Uint8Array(file)]), filename: defaultName || "file" };
    }
  }

  private async waitForJob(jobId: string): Promise<Record<string, any>> {
    const start = Date.now();
    let interval = POLL_INTERVAL;

    while (true) {
      if (Date.now() - start > this.maxWait) {
        throw new TimeoutError(`Job ${jobId} did not complete within ${this.maxWait / 1000}s`);
      }

      await new Promise((r) => setTimeout(r, interval));
      const job = await this.getJob(jobId);

      if (job.status === "completed") return job.result!;
      if (job.status === "failed") {
        throw new QomplementError(job.error?.message || "Job failed", undefined, job.error);
      }

      if (Date.now() - start > 30_000) {
        interval = Math.min(interval + 1000, 5000);
      }
    }
  }

  private parseExtractResult(result: Record<string, any>, jobId?: string): ExtractResult {
    return {
      fields: result.fields || {},
      tables: result.tables || [],
      documentType: result.document_type,
      language: result.language,
      confidence: result.confidence,
      pagesProcessed: result.pages_processed || 0,
      processingTimeMs: result.processing_time_ms || 0,
      model: result.model,
      detail: result.detail,
      chunks: result.chunks,
      jobId,
      raw: result,
    };
  }

  private async downloadFillResult(
    jobId: string,
    fillType: "pdf" | "excel",
    result: Record<string, any>
  ): Promise<FillPDFResult | FillExcelResult> {
    const fileBuffer = await this.download(jobId);

    if (fillType === "pdf") {
      const details: FieldDetail[] = (result.field_details || []).map((d: any) => ({
        fieldName: d.field_name,
        value: d.value,
        source: d.source,
        confidence: d.confidence,
      }));
      return {
        fileBuffer,
        fieldsFilled: result.fields_filled || 0,
        fieldsTotal: result.fields_total || 0,
        fieldDetails: details,
        jobId,
      };
    } else {
      return {
        fileBuffer,
        cellsWritten: result.cells_written || 0,
        sheetsModified: result.sheets_modified || [],
        jobId,
      };
    }
  }
}
