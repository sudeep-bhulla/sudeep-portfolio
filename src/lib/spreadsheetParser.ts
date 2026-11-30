export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
  sourceFormat: 'csv' | 'xlsx' | 'json';
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseDelimitedText(text: string, delimiter: string): ParsedSpreadsheet {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('File must include a header row and at least one data row.');
  }

  const headers = parseCsvLine(lines[0], delimiter).map((h, i) => h || `col_${i + 1}`);
  const rows: Record<string, string>[] = [];

  for (let r = 1; r < lines.length && rows.length < 1500; r++) {
    const vals = parseCsvLine(lines[r], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    rows.push(obj);
  }

  return { headers, rows, sourceFormat: 'csv' };
}

async function inflateRawBytes(compressed: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support native XLSX decompression. Please upload CSV.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const safeCopy = new Uint8Array(compressed.byteLength);
  safeCopy.set(compressed);
  await writer.write(safeCopy);
  await writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder('utf-8').decode(outBuf);
}

function extractZipEntries(buf: ArrayBuffer): Map<string, { method: number; data: Uint8Array }> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const entries = new Map<string, { method: number; data: Uint8Array }>();

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive structure.');
  }

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let ptr = cdOffset;

  for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const name = new TextDecoder('utf-8').decode(
      bytes.slice(ptr + 46, ptr + 46 + nameLen)
    );
    ptr += 46 + nameLen + extraLen + commentLen;

    if (view.getUint32(localHeaderOffset, true) === 0x04034b50) {
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      entries.set(name, {
        method,
        data: bytes.slice(dataStart, dataStart + compSize),
      });
    }
  }

  return entries;
}

async function readZipEntryText(
  entry: { method: number; data: Uint8Array } | undefined
): Promise<string | null> {
  if (!entry) return null;
  if (entry.method === 0) {
    return new TextDecoder('utf-8').decode(entry.data);
  }
  if (entry.method === 8) {
    return inflateRawBytes(entry.data);
  }
  throw new Error('Unsupported XLSX compression method.');
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

async function parseXlsxBuffer(buf: ArrayBuffer): Promise<ParsedSpreadsheet> {
  const entries = extractZipEntries(buf);
  const sharedStringsXml = await readZipEntryText(entries.get('xl/sharedStrings.xml'));
  let sheetKey = 'xl/worksheets/sheet1.xml';
  if (!entries.has(sheetKey)) {
    const firstSheet = Array.from(entries.keys()).find((k) =>
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)
    );
    if (!firstSheet) throw new Error('No worksheet found inside XLSX file.');
    sheetKey = firstSheet;
  }
  const sheetXml = await readZipEntryText(entries.get(sheetKey));
  if (!sheetXml) throw new Error('Worksheet XML is empty.');

  const parser = new DOMParser();
  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    const ssDoc = parser.parseFromString(sharedStringsXml, 'application/xml');
    const siNodes = Array.from(ssDoc.getElementsByTagName('si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tNodes.map((t) => t.textContent ?? '').join(''));
    }
  }

  const sheetDoc = parser.parseFromString(sheetXml, 'application/xml');
  const rowNodes = Array.from(sheetDoc.getElementsByTagName('row'));
  const matrix: string[][] = [];

  for (const rowNode of rowNodes.slice(0, 1501)) {
    const cells = Array.from(rowNode.getElementsByTagName('c'));
    const rowArr: string[] = [];
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const ref = cell.getAttribute('r') || '';
      const colIdx = ref ? colRefToIndex(ref) : i;
      const type = cell.getAttribute('t');
      const vNode = cell.getElementsByTagName('v')[0];
      const isNode = cell.getElementsByTagName('is')[0];

      let val = '';
      if (type === 's' && vNode?.textContent) {
        val = sharedStrings[Number(vNode.textContent)] ?? '';
      } else if (type === 'inlineStr' && isNode) {
        val = isNode.textContent ?? '';
      } else if (vNode?.textContent) {
        val = vNode.textContent;
      }
      rowArr[colIdx] = val.trim();
    }
    if (rowArr.some((v) => v !== undefined && v !== '')) {
      matrix.push(rowArr);
    }
  }

  if (matrix.length < 2) {
    throw new Error('Spreadsheet must contain a header row and at least one data row.');
  }

  const headers = matrix[0].map((h, i) => h || `col_${i + 1}`);
  const rows: Record<string, string>[] = matrix.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows, sourceFormat: 'xlsx' };
}

export async function parseUploadedSpreadsheet(file: File): Promise<ParsedSpreadsheet> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer();
    return parseXlsxBuffer(buf);
  }

  if (name.endsWith('.xls')) {
    const text = await file.text();
    if (text.includes('<Workbook') || text.includes('<Row')) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, 'application/xml');
      const rowNodes = Array.from(doc.getElementsByTagName('Row'));
      if (rowNodes.length >= 2) {
        const matrix = rowNodes.slice(0, 1501).map((rn) =>
          Array.from(rn.getElementsByTagName('Data')).map((d) => (d.textContent ?? '').trim())
        );
        const headers = matrix[0].map((h, i) => h || `col_${i + 1}`);
        const rows = matrix.slice(1).map((r) => {
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            obj[h] = r[idx] ?? '';
          });
          return obj;
        });
        return { headers, rows, sourceFormat: 'xlsx' };
      }
    }
    throw new Error(
      'Legacy binary .xls format cannot be decoded client-side. Save as .xlsx or .csv and re-upload.'
    );
  }

  if (name.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (!arr.length || typeof arr[0] !== 'object') {
      throw new Error('JSON file must contain an array of transaction objects.');
    }
    const headers = Object.keys(arr[0]);
    const rows = arr.slice(0, 1500).map((item) => {
      const rec: Record<string, string> = {};
      headers.forEach((h) => {
        rec[h] = item[h] !== undefined && item[h] !== null ? String(item[h]) : '';
      });
      return rec;
    });
    return { headers, rows, sourceFormat: 'json' };
  }

  const text = await file.text();
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : firstLine.includes(';') && !firstLine.includes(',')
    ? ';'
    : ',';
  return parseDelimitedText(text, delimiter);
}
