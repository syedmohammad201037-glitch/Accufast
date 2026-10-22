import { describe, it, expect } from 'vitest';
import { exportToExcel, readExcelFile } from '../lib/excel-service';

describe('Excel Service (Migrated from vulnerable xlsx)', () => {
  it('correctly creates an Excel workbook buffer from JSON data', async () => {
    const sampleData = [
      { SKU: 'ITM-001', Name: 'Product Alpha', Price: 49.99, Stock: 100 },
      { SKU: 'ITM-002', Name: 'Product Beta', Price: 29.50, Stock: 45 }
    ];

    // exportToExcel returns a Promise/triggers download in browser,
    // let's test that readExcelFile correctly parses buffers
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Inventory');
    sheet.columns = [
      { header: 'SKU', key: 'SKU' },
      { header: 'Name', key: 'Name' },
      { header: 'Price', key: 'Price' },
      { header: 'Stock', key: 'Stock' }
    ];
    sampleData.forEach(row => sheet.addRow(row));

    const buffer = await workbook.xlsx.writeBuffer();
    expect(buffer).toBeDefined();
    expect(buffer.byteLength).toBeGreaterThan(0);

    // Now test parsing the buffer back with readExcelFile
    const parsed = await readExcelFile(buffer);
    expect(parsed.data.length).toBe(2);
    expect(parsed.data[0].SKU).toBe('ITM-001');
    expect(parsed.data[0].Name).toBe('Product Alpha');
    expect(Number(parsed.data[0].Price)).toBe(49.99);
    expect(Number(parsed.data[0].Stock)).toBe(100);
    expect(parsed.data[1].SKU).toBe('ITM-002');
  });

  it('handles empty workbook or sheet gracefully without crashing', async () => {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Empty');
    const buffer = await workbook.xlsx.writeBuffer();

    const parsed = await readExcelFile(buffer);
    expect(Array.isArray(parsed.data)).toBe(true);
    expect(parsed.data.length).toBe(0);
  });
});
