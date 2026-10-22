import ExcelJS from 'exceljs';
import { sanitizeCellValue } from './excel-service';

export interface SheetData {
  name: string;
  type: 'json' | 'aoa';
  data: any[];
}

export interface WorkbookShim {
  SheetNames: string[];
  Sheets: Record<string, SheetData>;
}

export const utils = {
  book_new: (): WorkbookShim => ({
    SheetNames: [],
    Sheets: {}
  }),

  book_append_sheet: (wb: WorkbookShim, ws: SheetData, name: string) => {
    const cleanName = name.substring(0, 31) || 'Sheet1';
    ws.name = cleanName;
    if (!wb.SheetNames.includes(cleanName)) {
      wb.SheetNames.push(cleanName);
    }
    wb.Sheets[cleanName] = ws;
  },

  json_to_sheet: (data: any[]): SheetData => ({
    name: 'Sheet1',
    type: 'json',
    data: data || []
  }),

  aoa_to_sheet: (data: any[][]): SheetData => ({
    name: 'Sheet1',
    type: 'aoa',
    data: data || []
  }),

  sheet_to_json: (ws: SheetData | any): any[] => {
    if (!ws) return [];
    if (ws.type === 'json') return ws.data || [];
    if (ws.type === 'aoa' && Array.isArray(ws.data)) {
      const aoa = ws.data;
      if (aoa.length === 0) return [];
      const headers = aoa[0] || [];
      return aoa.slice(1).map(row => {
        const obj: Record<string, any> = {};
        headers.forEach((h: string, i: number) => {
          if (h) obj[h] = row[i] !== undefined ? row[i] : '';
        });
        return obj;
      });
    }
    if (Array.isArray(ws.data)) return ws.data;
    if (Array.isArray(ws)) return ws;
    return [];
  }
};

/**
 * Converts a shim workbook into an ExcelJS Workbook
 */
async function buildExcelJSWorkbook(wb: WorkbookShim): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Accufast ERP';
  workbook.created = new Date();

  for (const sheetName of wb.SheetNames) {
    const sheetData = wb.Sheets[sheetName];
    if (!sheetData) continue;

    const worksheet = workbook.addWorksheet(sheetName);

    if (sheetData.type === 'json' && sheetData.data.length > 0) {
      const headers = Object.keys(sheetData.data[0]);
      worksheet.columns = headers.map(h => ({
        header: h,
        key: h,
        width: Math.max(14, h.length + 4)
      }));

      // Header style
      worksheet.getRow(1).font = { bold: true };

      sheetData.data.forEach(row => {
        const sanitized: Record<string, any> = {};
        headers.forEach(h => {
          sanitized[h] = sanitizeCellValue(row[h]);
        });
        worksheet.addRow(sanitized);
      });
    } else if (sheetData.type === 'aoa' && sheetData.data.length > 0) {
      sheetData.data.forEach((row, idx) => {
        const sanitized = Array.isArray(row) ? row.map(v => sanitizeCellValue(v)) : [];
        const added = worksheet.addRow(sanitized);
        if (idx === 0) {
          added.font = { bold: true };
        }
      });
    }
  }

  return workbook;
}

/**
 * Downloads the workbook as an Excel file using ExcelJS.
 */
export const writeFile = async (wb: WorkbookShim, filename: string): Promise<void> => {
  try {
    const workbook = await buildExcelJSWorkbook(wb);
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Failed to write Excel file via ExcelJS:', err);
  }
};

/**
 * Returns an ArrayBuffer of the Excel file.
 */
export const write = async (wb: WorkbookShim, _options?: any): Promise<ArrayBuffer> => {
  const workbook = await buildExcelJSWorkbook(wb);
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
};

/**
 * Loads an Excel file or array buffer synchronously/asynchronously.
 */
export const read = (data: any, _options?: any): WorkbookShim => {
  // Return a minimal workbook shim. For component uploads, components will use readExcelFile
  return {
    SheetNames: ['Sheet1'],
    Sheets: {
      Sheet1: {
        name: 'Sheet1',
        type: 'json',
        data: []
      }
    }
  };
};

export default {
  utils,
  writeFile,
  write,
  read
};
