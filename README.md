# qomplement

Node.js/TypeScript SDK for the [Qomplement StructDatafy API](https://docs.qomplement.com) — extract structured data from documents and fill PDF/Excel forms with AI.

## Installation

```bash
npm install qomplement
```

## Quick Start

```typescript
import { Qomplement } from "qomplement";

const client = new Qomplement("sd_your_api_key");

const result = await client.extract("invoice.pdf");
console.log(result.fields);
// { invoice_number: '12345', client_name: 'Acme Corp', total: '$5,000.00' }
console.log(result.documentType); // 'invoice'
console.log(result.confidence);   // 94
```

## Extract

```typescript
// Basic extraction
const result = await client.extract("document.pdf");

// With full detail (entities, summary)
const result = await client.extract("document.pdf", { detail: true });
console.log(result.detail?.entities);
console.log(result.detail?.summary);

// Guided extraction with schema
const result = await client.extract("invoice.pdf", {
  schema: [
    { name: "invoice_number", type: "string" },
    { name: "total_amount", type: "number" },
  ],
});

// From Buffer
const buffer = fs.readFileSync("document.pdf");
const result = await client.extract(buffer);
```

## Fill PDF

```typescript
import * as fs from "fs";

// Fill using source documents
const result = await client.fillPDF("form.pdf", {
  source: "invoice.pdf",
});
fs.writeFileSync("filled_form.pdf", result.fileBuffer);

// Fill with natural language instructions
const result = await client.fillPDF("contract.pdf", {
  instructions: "Fill client name as 'Acme Corporation' and date as January 15, 2024",
});
fs.writeFileSync("filled_contract.pdf", result.fileBuffer);

// Fill with explicit field mappings
const result = await client.fillPDF("form.pdf", {
  fieldMappings: { client_name: "Acme Corp", date: "2024-01-15" },
});
fs.writeFileSync("filled_form.pdf", result.fileBuffer);

console.log(`Filled ${result.fieldsFilled}/${result.fieldsTotal} fields`);
```

## Fill Excel

```typescript
const result = await client.fillExcel("template.xlsx", {
  source: "invoice.pdf",
});
fs.writeFileSync("filled.xlsx", result.fileBuffer);
```

## Async Jobs

Large documents (>5 pages) are processed asynchronously. By default, the SDK polls and waits:

```typescript
// Waits automatically (default)
const result = await client.extract("large_document.pdf");

// Get job reference without waiting
const job = await client.extract("large_document.pdf", { wait: false });
console.log(job.id);     // job ID
console.log(job.status); // 'processing'

// Check later
const updated = await client.getJob(job.id);
if (updated.status === "completed") {
  console.log(updated.result);
}
```

## Usage

```typescript
const usage = await client.usage();
console.log(`Requests: ${usage.requests}`);
console.log(`Pages: ${usage.pagesProcessed}`);
```

## Configuration

```typescript
// From environment variable
process.env.QOMPLEMENT_API_KEY = "sd_your_api_key";
const client = new Qomplement();

// Custom options
const client = new Qomplement("sd_your_api_key", {
  baseUrl: "https://developer-api-testing.qomplement.com",
  timeout: 120_000,
  maxWait: 300_000,
});
```

## Error Handling

```typescript
import { Qomplement, AuthenticationError, RateLimitError, ValidationError } from "qomplement";

try {
  const result = await client.extract("document.pdf");
} catch (e) {
  if (e instanceof AuthenticationError) {
    console.log("Invalid API key");
  } else if (e instanceof RateLimitError) {
    console.log(`Rate limited. Retry after ${e.retryAfter}s`);
  } else if (e instanceof ValidationError) {
    console.log(`Invalid request: ${e.message}`);
  }
}
```

## TypeScript

Full TypeScript support with all types exported:

```typescript
import type { ExtractResult, FillPDFResult, Job, ExtractOptions } from "qomplement";
```

## Supported Formats

33+ file formats: PDF, DOCX, XLSX, PPTX, CSV, TXT, RTF, images (PNG, JPEG, HEIC, TIFF), and legacy formats (DOC, XLS, PPT).

## License

MIT
