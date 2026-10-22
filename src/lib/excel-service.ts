import ExcelJS from 'exceljs';

/**
 * Production-hardened Excel service utilizing ExcelJS.
 * Replaces vulnerable xlsx library and protects against formula injection and buffer exploits.
 */

// Helper to sanitize cell values against formula injection (CSV/XLSX injection)
export function sanitizeCellValue(val: any): any {
  if (typeof val === 'string') {
    if (['=', '+', '-', '@', '\t', '\r'].includes(val.charAt(0))) {
      return `'${val}`;
    }
  }
  return val;
}

/**
 * Parses an uploaded Excel file (from input type="file" or ArrayBuffer) into row objects.
 */
export async function readExcelFile(
  fileOrBuffer: File | ArrayBuffer | Uint8Array
): Promise<{ sheetNames: string[]; data: Record<string, any>[] }> {
  const workbook = new ExcelJS.Workbook();
  let arrayBuffer: ArrayBuffer;

  if (fileOrBuffer instanceof File) {
    arrayBuffer = await fileOrBuffer.arrayBuffer();
  } else if (fileOrBuffer instanceof Uint8Array) {
    const copy = new Uint8Array(fileOrBuffer.byteLength);
    copy.set(fileOrBuffer);
    arrayBuffer = copy.buffer;
  } else {
    arrayBuffer = fileOrBuffer;
  }

  await workbook.xlsx.load(arrayBuffer);

  const sheetNames = workbook.worksheets.map(ws => ws.name);
  if (sheetNames.length === 0) {
    return { sheetNames: [], data: [] };
  }

  const worksheet = workbook.worksheets[0];
  const rows: Record<string, any>[] = [];

  let headers: string[] = [];
  worksheet.eachRow((row, rowNumber) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    if (rowNumber === 1) {
      headers = values.map(v => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'object' && 'text' in (v as any)) return String((v as any).text).trim();
        return String(v).trim();
      });
    } else {
      const rowData: Record<string, any> = {};
      let hasData = false;

      headers.forEach((header, idx) => {
        if (!header) return;
        let cellVal = values[idx];
        if (cellVal !== undefined && cellVal !== null) {
          if (typeof cellVal === 'object') {
            if ('text' in cellVal) {
              cellVal = cellVal.text;
            } else if ('result' in cellVal) {
              cellVal = cellVal.result;
            }
          }
          rowData[header] = cellVal;
          hasData = true;
        } else {
          rowData[header] = '';
        }
      });

      if (hasData) {
        rows.push(rowData);
      }
    }
  });

  return { sheetNames, data: rows };
}

/**
 * Exports data rows to an Excel (.xlsx) file and triggers a browser download.
 */
export async function exportToExcel(
  filename: string,
  rows: Record<string, any>[],
  sheetName: string = 'Data'
): Promise<void> {
  if (!rows || rows.length === 0) return;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Accufast ERP';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName.substring(0, 31));
  const headers = Object.keys(rows[0]);

  worksheet.columns = headers.map(header => ({
    header: header.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()).trim(),
    key: header,
    width: Math.max(14, header.length + 4)
  }));

  // Style header row
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' }
  };

  rows.forEach(row => {
    const sanitizedRow: Record<string, any> = {};
    headers.forEach(h => {
      sanitizedRow[h] = sanitizeCellValue(row[h]);
    });
    worksheet.addRow(sanitizedRow);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Exports array of arrays (AOA) directly to Excel.
 */
export async function exportAoaToExcel(
  filename: string,
  data: any[][],
  sheetName: string = 'Report'
): Promise<void> {
  if (!data || data.length === 0) return;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Accufast ERP';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName.substring(0, 31));

  data.forEach((row, rowIdx) => {
    const sanitizedRow = row.map(val => sanitizeCellValue(val));
    const addedRow = worksheet.addRow(sanitizedRow);

    // Style first row as header if non-empty
    if (rowIdx === 0) {
      addedRow.font = { bold: true };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Exports multi-sheet workbook to Excel.
 */
export async function exportMultiSheetExcel(
  filename: string,
  sheets: { name: string; rows: Record<string, any>[] }[]
): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Accufast ERP';
  workbook.created = new Date();

  sheets.forEach(sheet => {
    const worksheet = workbook.addWorksheet(sheet.name.substring(0, 31));
    if (sheet.rows && sheet.rows.length > 0) {
      const headers = Object.keys(sheet.rows[0]);
      worksheet.columns = headers.map(header => ({
        header: header.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()).trim(),
        key: header,
        width: Math.max(14, header.length + 4)
      }));

      worksheet.getRow(1).font = { bold: true };

      sheet.rows.forEach(row => {
        const sanitizedRow: Record<string, any> = {};
        headers.forEach(h => {
          sanitizedRow[h] = sanitizeCellValue(row[h]);
        });
        worksheet.addRow(sanitizedRow);
      });
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  if (filename) {
    triggerDownload(buffer, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
  }
  return buffer as ArrayBuffer;
}

function triggerDownload(buffer: ExcelJS.Buffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
